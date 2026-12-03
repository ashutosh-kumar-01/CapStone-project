import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import QRCode from 'qrcode'
import mongoose from 'mongoose'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { fileTypeFromBuffer } from 'file-type'
import { config } from './config.js'
import { connectDatabase } from './db.js'
import {
  DatasetImport,
  Product,
  ProductPassport,
  Scan,
  User,
  VerificationSubmission,
} from './models.js'
import { authenticate, authorize, audit, errorHandler, notFound } from './middleware.js'
import { analyzeIngredients, analyzeNutrition, extractProductFields } from './gemini.js'
import { decodeBarcode, findOpenFoodFactsProduct } from './barcode.js'
import {
  getMissingFields,
  normalizeOpenFoodFactsRecord,
  normalizeProductRecord,
  parseCsv,
} from './product-catalog.js'
import { uploadProductImage } from './cloudinary.js'

const app = express()
const uploadDirectory = fileURLToPath(new URL('../uploads/', import.meta.url))
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      const error = new Error('Only JPEG, PNG, and WebP images are supported')
      error.status = 400
      callback(error)
      return
    }
    callback(null, true)
  },
})

async function lookupCatalogBarcode(barcode) {
  const existing = await Product.findOne({ barcode }).lean()
  if (existing) {
    return {
      found: true,
      source: 'PackPramaan database',
      barcode,
      name: existing.productName || existing.name,
      brands: existing.brand || null,
      categories: existing.category || null,
      quantity: existing.packSize || null,
      ingredients: existing.ingredients?.length
        ? existing.ingredients.join(', ')
        : existing.fields?.ingredientsText || null,
      allergens: existing.allergens?.join(', ') || null,
      nutrition: existing.nutrition || null,
      imageUrl: existing.packagingImages?.front || null,
      product: existing,
      notice: 'Stored product data; verification status is shown on the product record.',
    }
  }
  const lookup = await findOpenFoodFactsProduct(barcode)
  if (!lookup.found || !lookup.name) return lookup
  let data
  try {
    data = normalizeOpenFoodFactsRecord(lookup)
  } catch (error) {
    return {
      ...lookup,
      persistenceWarning: `The external record did not pass product validation and was not saved: ${error.message}`,
    }
  }
  try {
    const product = await Product.create({ ...data, barcodeInfo: lookup })
    return { ...lookup, productId: product.id, product }
  } catch (error) {
    if (error.code === 11000) {
      const duplicate = await Product.findOne({ barcode }).lean()
      if (duplicate) return { ...lookup, productId: String(duplicate._id), product: duplicate }
    }
    throw error
  }
}

function isValidObjectId(value) {
  return mongoose.isValidObjectId(value)
}

function extractNutritionRecord(extraction) {
  const nutrition = Object.fromEntries([
    'energy', 'protein', 'carbohydrates', 'totalSugar', 'addedSugar', 'totalFat',
    'saturatedFat', 'transFat', 'sodium', 'fibre',
  ].map((key) => [key, null]))
  const aliases = new Map([
    ['energy', 'energy'],
    ['protein', 'protein'],
    ['carbohydrate', 'carbohydrates'],
    ['carbohydrates', 'carbohydrates'],
    ['total sugar', 'totalSugar'],
    ['sugars', 'totalSugar'],
    ['sugar', 'totalSugar'],
    ['added sugar', 'addedSugar'],
    ['total fat', 'totalFat'],
    ['fat', 'totalFat'],
    ['saturated fat', 'saturatedFat'],
    ['trans fat', 'transFat'],
    ['sodium', 'sodium'],
    ['fibre', 'fibre'],
    ['fiber', 'fibre'],
  ])
  const values = Array.isArray(extraction?.values) ? extraction.values : []
  for (const item of values) {
    const key = aliases.get(String(item.nutrient || '').trim().toLowerCase())
    const amountText = String(item.amount ?? '').trim().replace(/,/g, '')
    if (!key || !/^\d+(?:\.\d+)?$/.test(amountText)) continue
    const amount = Number(amountText)
    if (Number.isFinite(amount)) nutrition[key] = amount
  }
  return {
    ...nutrition,
    declaredBasis: extraction?.declaredBasis || null,
    basis: extraction?.declaredBasis || null,
    values,
  }
}

function parsePrintedPrice(value) {
  if (typeof value !== 'string') return null
  const match = value.trim().replace(/,/g, '').match(/^(?:(?:INR|Rs\.?|₹)\s*)?(\d+(?:\.\d+)?)$/i)
  return match ? Number(match[1]) : null
}

app.use(helmet())
app.use(cors({ origin: config.frontendUrl, credentials: true }))
app.use(express.json({ limit: '6mb' }))

app.get('/api/health', (_req, res) => {
  const database = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  res.json({ ok: database === 'connected', database, services: {
    gemini: Boolean(config.geminiKey),
    fastapi: Boolean(config.fastApiUrl),
  } })
})

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { name, email, password, role = 'consumer' } = req.body
    if (!name || !email || typeof password !== 'string' || password.length < 10) {
      return res.status(400).json({ error: 'Name, email, and a 10-character password are required' })
    }
    if (!['consumer', 'manufacturer'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' })
    }
    const existing = await User.findOne({ email: email.toLowerCase().trim() })
    if (existing) return res.status(409).json({ error: 'Email is already registered' })
    const passwordHash = await bcrypt.hash(password, 12)
    const user = await User.create({ name, email, passwordHash, role })
    const token = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: '8h' })
    res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } })
  } catch (error) { next(error) }
})

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body
    const user = await User.findOne({ email: String(email || '').toLowerCase().trim() }).select('+passwordHash')
    if (!user || !(await user.verifyPassword(String(password || '')))) {
      return res.status(401).json({ error: 'Unknown email or password' })
    }
    const token = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: '8h' })
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } })
  } catch (error) { next(error) }
})

app.get('/api/demo/catalog', authenticate, async (_req, res, next) => {
  try {
    const [products, scans] = await Promise.all([
      Product.find({ demoSet: 'classroom-v1' }).sort({ demoIndex: 1 }).lean(),
      Scan.find({ demoSet: 'classroom-v1' }).populate('productId').sort({ createdAt: -1 }).lean(),
    ])
    res.json({
      demo: true,
      notice: 'Synthetic classroom data. No images were scanned and no OCR or compliance assessments were performed.',
      products,
      scans,
    })
  } catch (error) { next(error) }
})

app.get('/api/products/barcode/:code', authenticate, async (req, res, next) => {
  try {
    const barcode = String(req.params.code || '')
    if (!/^\d{8,14}$/.test(barcode)) {
      return res.status(400).json({ error: 'Barcode must contain 8 to 14 digits' })
    }
    res.json(await lookupCatalogBarcode(barcode))
  } catch (error) { next(error) }
})

app.post('/api/products/barcode', authenticate, async (req, res, next) => {
  try {
    const barcode = String(req.body?.barcode || '').trim()
    if (!/^\d{8,14}$/.test(barcode)) {
      return res.status(400).json({ error: 'Barcode must contain 8 to 14 digits' })
    }
    res.json(await lookupCatalogBarcode(barcode))
  } catch (error) { next(error) }
})

app.get('/api/products', authenticate, async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25))
    const filter = {}
    if (typeof req.query.category === 'string') filter.category = req.query.category.slice(0, 100)
    if (typeof req.query.verificationStatus === 'string') {
      if (!['pending', 'verified', 'unverified', 'rejected'].includes(req.query.verificationStatus)) {
        return res.status(400).json({ error: 'Invalid verificationStatus filter' })
      }
      filter.verificationStatus = req.query.verificationStatus
    }
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const escaped = req.query.q.trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      filter.$or = [
        { productName: { $regex: escaped, $options: 'i' } },
        { name: { $regex: escaped, $options: 'i' } },
        { brand: { $regex: escaped, $options: 'i' } },
        { barcode: { $regex: escaped } },
      ]
    }
    const [products, total] = await Promise.all([
      Product.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ])
    res.json({ products, page, limit, total })
  } catch (error) { next(error) }
})

app.get('/api/products/:id', authenticate, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product id' })
    const product = await Product.findById(req.params.id).lean()
    if (!product) return res.status(404).json({ error: 'Product not found' })
    res.json(product)
  } catch (error) { next(error) }
})

app.post('/api/products/import', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    const record = { ...(req.body?.product || req.body) }
    if (!record.source && req.body?.source) record.source = req.body.source
    if (!record.sourceUrl && req.body?.sourceUrl) record.sourceUrl = req.body.sourceUrl
    let product
    try {
      product = normalizeProductRecord(record)
    } catch (error) {
      return res.status(400).json({ error: error.message })
    }
    const duplicate = await Product.findOne({
      $or: [{ barcode: product.barcode }, ...(product.sku ? [{ sku: product.sku }] : [])],
    }).select('_id barcode sku').lean()
    if (duplicate) return res.status(409).json({ error: 'A product with this barcode or SKU already exists', duplicateId: duplicate._id })
    const saved = await Product.create(product)
    await DatasetImport.create({
      source: product.source,
      sourceUrl: product.sourceUrl,
      importedBy: req.auth.sub,
      received: 1,
      inserted: 1,
    })
    res.status(201).json({ product: saved, imported: 1 })
  } catch (error) { next(error) }
})

app.post('/api/products/bulk-import', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    let rows = req.body?.records
    if (typeof req.body?.csv === 'string') {
      try {
        rows = parseCsv(req.body.csv)
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }
    }
    if (req.body?.sourceUrl != null) {
      try {
        const sourceUrl = new URL(req.body.sourceUrl)
        if (!['http:', 'https:'].includes(sourceUrl.protocol)) throw new Error('invalid protocol')
      } catch {
        return res.status(400).json({ error: 'sourceUrl must be an HTTP(S) URL' })
      }
    }
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500) {
      return res.status(400).json({ error: 'Provide 1 to 500 records or CSV text' })
    }
    const report = { received: rows.length, inserted: 0, skipped: 0, errors: [] }
    const normalized = []
    const seenBarcodes = new Set()
    const seenSkus = new Set()
    for (const [index, row] of rows.entries()) {
      try {
        const product = normalizeProductRecord({
          ...row,
          source: row.source || req.body?.source,
          sourceUrl: row.sourceUrl || req.body?.sourceUrl,
        })
        if (seenBarcodes.has(product.barcode) || (product.sku && seenSkus.has(product.sku))) {
          report.skipped += 1
          report.errors.push({ row: index + 1, reason: 'Duplicate barcode or SKU within this import' })
          continue
        }
        seenBarcodes.add(product.barcode)
        if (product.sku) seenSkus.add(product.sku)
        normalized.push({ row: index + 1, product })
      } catch (error) {
        report.skipped += 1
        report.errors.push({ row: index + 1, reason: error.message })
      }
    }
    if (normalized.length) {
      const barcodes = normalized.map(({ product }) => product.barcode)
      const skus = normalized.map(({ product }) => product.sku).filter(Boolean)
      const existing = await Product.find({
        $or: [{ barcode: { $in: barcodes } }, ...(skus.length ? [{ sku: { $in: skus } }] : [])],
      }).select('barcode sku').lean()
      const existingBarcodes = new Set(existing.map((product) => product.barcode).filter(Boolean))
      const existingSkus = new Set(existing.map((product) => product.sku).filter(Boolean))
      for (const item of normalized) {
        if (existingBarcodes.has(item.product.barcode) || (item.product.sku && existingSkus.has(item.product.sku))) {
          report.skipped += 1
          report.errors.push({ row: item.row, reason: 'Barcode or SKU already exists in the product catalog' })
          continue
        }
        try {
          await Product.create(item.product)
          existingBarcodes.add(item.product.barcode)
          if (item.product.sku) existingSkus.add(item.product.sku)
          report.inserted += 1
        } catch (error) {
          report.skipped += 1
          report.errors.push({
            row: item.row,
            reason: error.code === 11000 ? 'Duplicate barcode or SKU' : 'Product failed database validation',
          })
        }
      }
    }
    const source = String(req.body?.source || rows[0]?.source || 'manual import').slice(0, 120)
    await DatasetImport.create({
      source,
      sourceUrl: req.body?.sourceUrl,
      importedBy: req.auth.sub,
      received: report.received,
      inserted: report.inserted,
      skipped: report.skipped,
      rowErrors: report.errors.slice(0, 100),
    })
    res.status(200).json(report)
  } catch (error) { next(error) }
})

app.post('/api/products/upload-images', authenticate, authorize('admin'), upload.array('images', 4), async (req, res, next) => {
  try {
    const productId = String(req.body?.productId || '')
    if (!isValidObjectId(productId)) return res.status(400).json({ error: 'A valid productId is required' })
    if (!req.files?.length) return res.status(400).json({ error: 'Attach at least one product image' })
    const views = String(req.body?.views || '').split(',').map((view) => view.trim())
    const allowedViews = ['front', 'back', 'ingredients', 'nutrition', 'barcode']
    if (views.length !== req.files.length || views.some((view) => !allowedViews.includes(view))
      || new Set(views).size !== views.length) {
      return res.status(400).json({ error: 'Provide one valid view (front, back, ingredients, nutrition, barcode) per image' })
    }
    const product = await Product.findById(productId)
    if (!product) return res.status(404).json({ error: 'Product not found' })
    const detectedFiles = []
    for (const [index, file] of req.files.entries()) {
      const signature = await fileTypeFromBuffer(file.buffer)
      if (!signature || !['image/jpeg', 'image/png', 'image/webp'].includes(signature.mime)) {
        return res.status(400).json({ error: `Image ${index + 1} is not a valid JPEG, PNG, or WebP file` })
      }
      detectedFiles.push({ file, mimeType: signature.mime })
    }
    const images = {}
    for (const [index, { file, mimeType }] of detectedFiles.entries()) {
      const uploaded = await uploadProductImage(file.buffer, mimeType)
      images[views[index]] = uploaded.url
    }
    product.packagingImages = { ...product.packagingImages?.toObject?.(), ...images }
    for (const [field, url] of Object.entries(images)) {
      product.fieldEvidence.push({
        field: `packagingImages.${field}`,
        value: url,
        source: 'Cloudinary upload',
        sourceUrl: url,
        capturedAt: new Date(),
      })
    }
    product.missingFields = getMissingFields(product.toObject())
    await product.save()
    res.json({ product, uploaded: Object.keys(images).length })
  } catch (error) { next(error) }
})

app.patch('/api/products/:id', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product id' })
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Provide product fields to update' })
    }
    const editableFields = [
      'productName', 'brand', 'category', 'subCategory', 'description', 'packSize', 'unit', 'mrp',
      'manufacturer', 'countryOfOrigin', 'manufacturingDate', 'expiryDate', 'ingredients', 'additives',
      'allergens', 'nutrition', 'nutritionBasis', 'fssaiLicenseNumber', 'packagingImages', 'fieldEvidence',
      'source', 'sourceUrl', 'sourceLicense', 'sku', 'barcode', 'fields',
    ]
    const changes = {}
    for (const field of editableFields) {
      if (Object.hasOwn(req.body, field)) changes[field] = req.body[field]
    }
    if (!Object.keys(changes).length) return res.status(400).json({ error: 'No editable fields supplied' })
    if (changes.productName != null) {
      changes.productName = String(changes.productName).trim()
      if (!changes.productName || changes.productName.length > 240) {
        return res.status(400).json({ error: 'productName must be 1 to 240 characters' })
      }
      changes.name = changes.productName
    }
    if (changes.barcode != null && !/^\d{8,14}$/.test(String(changes.barcode))) {
      return res.status(400).json({ error: 'Barcode must contain 8 to 14 digits' })
    }
    if (changes.mrp != null && (!Number.isFinite(Number(changes.mrp)) || Number(changes.mrp) < 0)) {
      return res.status(400).json({ error: 'mrp must be a non-negative number or null' })
    }
    for (const [field, maxLength] of Object.entries({
      brand: 160,
      category: 120,
      subCategory: 120,
      description: 2000,
      packSize: 100,
      unit: 30,
      manufacturer: 240,
      countryOfOrigin: 120,
      manufacturingDate: 80,
      expiryDate: 80,
      nutritionBasis: 100,
      fssaiLicenseNumber: 100,
      source: 120,
      sourceLicense: 500,
      sku: 120,
    })) {
      if (changes[field] != null && (typeof changes[field] !== 'string' || changes[field].length > maxLength)) {
        return res.status(400).json({ error: `${field} must be a string of at most ${maxLength} characters` })
      }
    }
    if (changes.sourceUrl != null) {
      let sourceUrl
      if (typeof changes.sourceUrl !== 'string') {
        return res.status(400).json({ error: 'sourceUrl must be an HTTP(S) URL or null' })
      }
      try {
        sourceUrl = new URL(changes.sourceUrl)
      } catch {
        return res.status(400).json({ error: 'sourceUrl must be an HTTP(S) URL or null' })
      }
      if (!['http:', 'https:'].includes(sourceUrl.protocol)) {
        return res.status(400).json({ error: 'sourceUrl must be an HTTP(S) URL or null' })
      }
    }
    for (const field of ['ingredients', 'additives', 'allergens']) {
      if (changes[field] != null && (!Array.isArray(changes[field])
        || changes[field].some((item) => typeof item !== 'string' || item.length > 500))) {
        return res.status(400).json({ error: `${field} must be an array of strings` })
      }
    }
    if (changes.fieldEvidence != null && (!Array.isArray(changes.fieldEvidence)
      || changes.fieldEvidence.length > 200
      || changes.fieldEvidence.some((item) => !item || typeof item !== 'object'
        || typeof item.field !== 'string' || !item.field.trim()))) {
      return res.status(400).json({ error: 'fieldEvidence must be an array of named field evidence' })
    }
    if (changes.packagingImages) {
      if (typeof changes.packagingImages !== 'object' || Array.isArray(changes.packagingImages)) {
        return res.status(400).json({ error: 'packagingImages must be an object' })
      }
      try {
        normalizeProductRecord({
          productName: 'validation-only',
          barcode: '00000000',
          source: 'validation',
          sourceUrl: 'https://example.invalid',
          packagingImages: changes.packagingImages,
        })
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }
    }
    if (changes.nutrition != null) {
      try {
        normalizeProductRecord({
          productName: 'validation-only',
          barcode: '00000000',
          source: 'validation',
          sourceUrl: 'https://example.invalid',
          nutrition: changes.nutrition,
        })
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }
    }
    const product = await Product.findById(req.params.id)
    if (!product) return res.status(404).json({ error: 'Product not found' })
    if (changes.barcode && changes.barcode !== product.barcode) {
      const duplicate = await Product.findOne({ barcode: changes.barcode, _id: { $ne: product._id } }).select('_id').lean()
      if (duplicate) return res.status(409).json({ error: 'Another product already uses this barcode' })
    }
    if (changes.sku && changes.sku !== product.sku) {
      const duplicate = await Product.findOne({ sku: changes.sku, _id: { $ne: product._id } }).select('_id').lean()
      if (duplicate) return res.status(409).json({ error: 'Another product already uses this SKU' })
    }
    const additionalEvidence = changes.fieldEvidence || []
    const changedFields = Object.entries(changes).filter(([field, value]) => (
      field !== 'fieldEvidence' && JSON.stringify(product[field]) !== JSON.stringify(value)
    ))
    delete changes.fieldEvidence
    Object.assign(product, changes)
    if (changes.productName) product.name = changes.productName
    for (const evidence of additionalEvidence) {
      product.fieldEvidence.push({
        ...evidence,
        source: evidence.source || 'Administrator-supplied evidence',
        actorId: req.auth.sub,
        capturedAt: new Date(),
      })
    }
    for (const [field, value] of changedFields) {
      product.fieldEvidence.push({
        field,
        value,
        source: 'Administrator correction',
        sourceUrl: changes.sourceUrl || product.sourceUrl,
        actorId: req.auth.sub,
        capturedAt: new Date(),
      })
    }
    product.missingFields = getMissingFields(product.toObject())
    await product.save()
    res.json({ product })
  } catch (error) { next(error) }
})

app.delete('/api/products/:id', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product id' })
    const product = await Product.findByIdAndDelete(req.params.id)
    if (!product) return res.status(404).json({ error: 'Product not found' })
    res.json({ deleted: true, id: String(product._id) })
  } catch (error) { next(error) }
})

const processScan = async (req, res, next) => {
  const storedPaths = []
  let createdProduct
  let createdScan
  let productCreatedHere = false
  try {
    if (!req.files?.length) return res.status(400).json({ error: 'Attach at least one product image' })

    const validatedFiles = []
    for (const [index, file] of req.files.entries()) {
      const signature = await fileTypeFromBuffer(file.buffer)
      if (!signature || !['image/jpeg', 'image/png', 'image/webp'].includes(signature.mime)) {
        return res.status(400).json({ error: `Image ${index + 1} is not a valid JPEG, PNG, or WebP file` })
      }
      validatedFiles.push({ ...file, detectedMime: signature.mime, view: req.body[`view${index}`] || 'other' })
    }

    const form = new FormData()
    validatedFiles.forEach((file, index) => {
      form.append('files', new Blob([file.buffer], { type: file.detectedMime }), `package-image-${index + 1}`)
    })

    const warnings = []
    let ocrAvailable = true
    let ocrResult = {
      images: validatedFiles.map((file) => ({
        name: file.originalname,
        text: '',
        lines: [],
        confidence: 0,
      })),
      ocrConfidence: 0,
    }
    try {
      const ocrResponse = await fetch(`${config.fastApiUrl.replace(/\/$/, '')}/api/ocr`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(120000),
      })
      if (!ocrResponse.ok) {
        const detail = await ocrResponse.json().catch(() => ({}))
        if (ocrResponse.status >= 500) {
          ocrAvailable = false
          warnings.push(`OCR service returned HTTP ${ocrResponse.status}; Gemini used image context without OCR text.`)
        } else {
          const failure = new Error(detail.detail || `OCR service returned HTTP ${ocrResponse.status}`)
          failure.status = 502
          throw failure
        }
      } else {
        try {
          ocrResult = await ocrResponse.json()
        } catch {
          const failure = new Error('OCR service returned invalid JSON')
          failure.status = 502
          throw failure
        }
      }
    } catch (error) {
      if (error.status) throw error
      ocrAvailable = false
      warnings.push(error.name === 'TimeoutError'
        ? 'OCR service timed out; Gemini used image context without OCR text.'
        : 'OCR service is unavailable; Gemini used image context without OCR text.')
    }
    if (!Array.isArray(ocrResult.images) || ocrResult.images.length !== validatedFiles.length) {
      const failure = new Error('OCR service returned an invalid image result')
      failure.status = 502
      throw failure
    }

    let barcode = null
    for (const file of validatedFiles) {
      barcode = await decodeBarcode(file.buffer)
      if (barcode) break
    }

    let barcodeLookup = null
    if (barcode && /^\d{8,14}$/.test(barcode.value)) {
      barcodeLookup = await lookupCatalogBarcode(barcode.value)
      if (!barcodeLookup.found) warnings.push(barcodeLookup.reason)
    } else if (barcode) {
      barcodeLookup = {
        found: false,
        source: 'barcode image decoder',
        value: barcode.value,
        format: barcode.format,
        reason: 'Decoded code is not a product-number barcode; it was not followed or treated as verified data.',
      }
    } else {
      warnings.push('No supported product barcode was detected in the uploaded images.')
    }

    const geminiImages = []
    for (const file of validatedFiles) {
      const data = await sharp(file.buffer)
        .rotate()
        .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 78 })
        .toBuffer()
      geminiImages.push({ mimeType: 'image/jpeg', data })
    }
    if (geminiImages.reduce((sum, image) => sum + image.data.length, 0) > 15 * 1024 * 1024) {
      const tooLarge = new Error('Images remain too large after compression. Upload fewer or smaller photos.')
      tooLarge.status = 413
      throw tooLarge
    }

    const extractedProduct = await extractProductFields({
      ocrResults: ocrResult.images,
      images: geminiImages,
    })
    const nutrition = extractNutritionRecord(extractedProduct.nutrition)
    const extractedName = extractedProduct.productName.value
    const barcodeNumber = barcode && /^\d{8,14}$/.test(barcode.value) ? barcode.value : null
    const name = extractedName || barcodeLookup?.name
    if (!name) {
      const unidentified = new Error('The package could not be identified. Upload clearer photos or correct the product name before saving.')
      unidentified.status = 422
      throw unidentified
    }

    await mkdir(uploadDirectory, { recursive: true })
    const imageRecords = []
    for (const [index, file] of validatedFiles.entries()) {
      const extension = file.detectedMime === 'image/jpeg' ? '.jpg' : file.detectedMime === 'image/png' ? '.png' : '.webp'
      const filename = `${randomUUID()}${extension}`
      const absolutePath = path.join(uploadDirectory, filename)
      await writeFile(absolutePath, file.buffer, { flag: 'wx' })
      storedPaths.push(absolutePath)
      imageRecords.push({
        view: file.view,
        originalName: file.originalname.slice(0, 180),
        mimeType: file.detectedMime,
        size: file.size,
        storedPath: path.join('uploads', filename),
        ocr: {
          text: ocrResult.images[index].text || '',
          confidence: ocrResult.images[index].confidence || 0,
        },
      })
    }

    const productData = {
      name,
      productName: name,
      brand: extractedProduct.brand.value || barcodeLookup?.brands || null,
      category: extractedProduct.category.value || barcodeLookup?.categories || null,
      barcode: barcodeNumber,
      barcodeInfo: barcodeLookup,
      packSize: extractedProduct.netQuantity.value || null,
      mrp: parsePrintedPrice(extractedProduct.mrp.value),
      manufacturer: extractedProduct.manufacturerOrPacker.value || null,
      fssaiLicenseNumber: extractedProduct.fssaiLicenseNumber.value || null,
      fssaiVerificationStatus: 'not_checked',
      countryOfOrigin: extractedProduct.countryOfOrigin.value || null,
      nutritionBasis: extractedProduct.nutrition.declaredBasis || null,
      sourceUrl: barcodeLookup?.sourceUrl || null,
      fields: {
        netQuantity: extractedProduct.netQuantity.value,
        mrp: extractedProduct.mrp.value,
        batchOrLotNumber: extractedProduct.batchOrLotNumber.value,
        manufactureDate: extractedProduct.manufactureDate.value,
        bestBeforeOrUseBy: extractedProduct.bestBeforeOrUseBy.value,
        fssaiLicenseNumber: extractedProduct.fssaiLicenseNumber.value,
        manufacturerAddress: extractedProduct.manufacturerAddress.value,
        customerCare: extractedProduct.customerCare.value,
        countryOfOrigin: extractedProduct.countryOfOrigin.value,
      },
      nutrition,
      ingredients: extractedProduct.ingredients.value || [],
      allergens: extractedProduct.allergenDeclaration.value
        ? [extractedProduct.allergenDeclaration.value]
        : [],
      extractionSource: ocrAvailable ? 'PaddleOCR + Gemini multimodal' : 'Gemini multimodal (OCR unavailable)',
      source: 'PaddleOCR + Gemini multimodal',
      verificationStatus: 'pending',
      missingFields: [],
      fieldEvidence: Object.entries(extractedProduct).flatMap(([field, value]) => (
        value && Array.isArray(value.evidence)
          ? [{ field, value: value.value, source: 'Gemini extraction', evidence: JSON.stringify(value.evidence) }]
          : []
      )).concat((extractedProduct.nutrition?.values || []).map((item) => ({
        field: `nutrition.${item.nutrient}`,
        value: item.amount,
        source: 'Gemini extraction',
        evidence: item.exactText || null,
      }))),
      packagingImages: {},
      ownerId: req.auth.sub,
    }
    productData.missingFields = [...new Set([
      ...getMissingFields(productData),
      ...(extractedProduct.unreadableOrMissingFields || []),
    ])]
    if (barcodeNumber) createdProduct = await Product.findOne({ barcode: barcodeNumber })
    if (!createdProduct) {
      createdProduct = await Product.create(productData)
      productCreatedHere = true
    }
    const scan = await Scan.create({
      userId: req.auth.sub,
      productId: createdProduct._id,
      status: 'completed',
      images: imageRecords,
      extractedProduct,
      decodedBarcode: barcode,
      barcodeLookup,
      ocrConfidence: ocrResult.ocrConfidence || 0,
      ocrAvailable,
      processingWarnings: warnings,
      findings: [],
      summary: { pass: 0, review: 0, fail: 0 },
    })
    createdScan = scan
    await VerificationSubmission.create({
      productId: createdProduct._id,
      scanId: scan._id,
      submittedBy: req.auth.sub,
      evidence: {
        extraction: extractedProduct,
        decodedBarcode: barcode,
        barcodeSource: barcodeLookup?.source || null,
        ocrConfidence: ocrResult.ocrConfidence || 0,
      },
    })

    res.status(201).json({
      scanId: scan.id,
      productId: createdProduct.id,
      status: scan.status,
      product: createdProduct,
      scan: {
        id: scan.id,
        ocrConfidence: scan.ocrConfidence,
        ocrAvailable: scan.ocrAvailable,
        images: scan.images,
        extractedProduct: scan.extractedProduct,
        barcode: scan.decodedBarcode,
        barcodeLookup: scan.barcodeLookup,
        processingWarnings: scan.processingWarnings,
        compliance: { status: 'not_assessed', reason: 'No verified deterministic rule engine is configured.' },
      },
    })
  } catch (error) {
    await Promise.all(storedPaths.map((filePath) => unlink(filePath).catch(() => {})))
    if (createdScan) await Scan.deleteOne({ _id: createdScan._id }).catch(() => {})
    if (productCreatedHere && createdProduct) {
      await Product.deleteOne({ _id: createdProduct._id }).catch(() => {})
    }
    next(error)
  }
}

app.post('/api/scans/process', authenticate, upload.array('images', 4), processScan)
app.post('/api/products/scan', authenticate, upload.array('images', 4), processScan)

app.post('/api/scans', authenticate, upload.array('images', 4), audit('scan.create'), async (req, res, next) => {
  try {
    if (!req.files?.length) return res.status(400).json({ error: 'At least one image is required' })
    const unsupported = req.files.find((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype))
    if (unsupported) return res.status(400).json({ error: 'Only JPG, PNG, and WebP images are supported' })

    const scan = await Scan.create({
      userId: req.auth.sub,
      status: 'queued',
      images: req.files.map((file, index) => ({
        view: req.body[`view${index}`] || (index === 0 ? 'front' : 'other'),
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
      })),
    })
    res.status(202).json({ scanId: scan.id, status: scan.status })
  } catch (error) { next(error) }
})

app.get('/api/scans/:id', authenticate, async (req, res, next) => {
  try {
    const scan = await Scan.findById(req.params.id).populate('productId')
    if (!scan) return res.status(404).json({ error: 'Scan not found' })
    if (String(scan.userId) !== req.auth.sub) {
      return res.status(403).json({ error: 'Insufficient permissions' })
    }
    res.json(scan)
  } catch (error) { next(error) }
})

app.post('/api/ai/extract', authenticate, async (req, res, next) => {
  try {
    const { ocrText = '', imageCount = 0 } = req.body
    if (typeof ocrText !== 'string' || !ocrText.trim() || ocrText.length > 16000) {
      return res.status(400).json({ error: 'Provide OCR text between 1 and 16,000 characters' })
    }
    const count = Number(imageCount)
    if (!Number.isInteger(count) || count < 0 || count > 4) {
      return res.status(400).json({ error: 'imageCount must be an integer from 0 to 4' })
    }
    const extraction = await extractProductFields({
      ocrResults: [{ name: 'Provided OCR text', text: ocrText, confidence: 0 }],
    })
    res.json({ extraction, model: config.geminiModel })
  } catch (error) {
    next(error)
  }
})

app.post('/api/ai/analyze-ingredients', authenticate, async (req, res, next) => {
  try {
    let ingredients = req.body?.ingredients
    if (req.body?.productId) {
      if (!isValidObjectId(req.body.productId)) return res.status(400).json({ error: 'Invalid productId' })
      const product = await Product.findById(req.body.productId).select('ingredients').lean()
      if (!product) return res.status(404).json({ error: 'Product not found' })
      ingredients = product.ingredients
    }
    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      return res.status(400).json({ error: 'Provide label ingredients or a productId with stored ingredients' })
    }
    const analysis = await analyzeIngredients(ingredients)
    res.json({ analysis, model: config.geminiModel, notice: 'AI explanation only; not a safety or regulatory determination.' })
  } catch (error) { next(error) }
})

app.post('/api/ai/nutrition-analysis', authenticate, async (req, res, next) => {
  try {
    let nutrition = req.body?.nutrition
    let basis = req.body?.basis
    if (req.body?.productId) {
      if (!isValidObjectId(req.body.productId)) return res.status(400).json({ error: 'Invalid productId' })
      const product = await Product.findById(req.body.productId).select('nutrition nutritionBasis').lean()
      if (!product) return res.status(404).json({ error: 'Product not found' })
      nutrition = product.nutrition
      basis = product.nutritionBasis
    }
    const analysis = await analyzeNutrition(nutrition, basis)
    res.json({ analysis, model: config.geminiModel, notice: 'AI explanation of declared label values; not medical advice or a compliance determination.' })
  } catch (error) { next(error) }
})

app.post('/api/compliance/check/:id', authenticate, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product id' })
    const product = await Product.findById(req.params.id).select('productName name verificationStatus').lean()
    if (!product) return res.status(404).json({ error: 'Product not found' })
    res.json({
      productId: String(product._id),
      status: 'NEEDS_REVIEW',
      findings: [],
      ruleVersion: null,
      governmentCertified: false,
      reason: 'No current, versioned FSSAI and Legal Metrology rule set is configured; no compliance conclusion was made.',
    })
  } catch (error) { next(error) }
})

app.post('/api/verification/submit', authenticate, async (req, res, next) => {
  try {
    const productId = String(req.body?.productId || '')
    if (!isValidObjectId(productId)) return res.status(400).json({ error: 'A valid productId is required' })
    const product = await Product.findById(productId).select('_id')
    if (!product) return res.status(404).json({ error: 'Product not found' })
    const evidence = req.body?.evidence
    if (evidence != null && (typeof evidence !== 'object' || Array.isArray(evidence))) {
      return res.status(400).json({ error: 'evidence must be an object' })
    }
    const submission = await VerificationSubmission.create({
      productId,
      submittedBy: req.auth.sub,
      evidence: evidence || {},
    })
    res.status(201).json({
      submission,
      notice: 'Submission is pending human review; submission does not indicate government certification.',
    })
  } catch (error) { next(error) }
})

app.patch('/api/verification/:id', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid submission id' })
    const { status, reviewNote } = req.body || {}
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'status must be approved or rejected' })
    }
    const submission = await VerificationSubmission.findById(req.params.id)
    if (!submission) return res.status(404).json({ error: 'Verification submission not found' })
    submission.status = status
    submission.reviewNote = typeof reviewNote === 'string' ? reviewNote.slice(0, 2000) : ''
    submission.reviewedBy = req.auth.sub
    submission.reviewedAt = new Date()
    await submission.save()
    if (submission.productId) {
      await Product.findByIdAndUpdate(submission.productId, {
        $set: {
          verificationStatus: status === 'approved' ? 'verified' : 'rejected',
          ...(status === 'approved' ? { lastVerifiedAt: submission.reviewedAt } : {}),
        },
      })
    }
    res.json({
      submission,
      notice: 'Human review status is not a government certification or FSSAI licence verification.',
    })
  } catch (error) { next(error) }
})

app.get('/api/admin/dataset-stats', authenticate, authorize('admin'), async (_req, res, next) => {
  try {
    const [
      totalProducts,
      completeProducts,
      verifiedProducts,
      pendingProducts,
      missingImages,
      duplicates,
      bySource,
      recentScans,
      importHistory,
    ] = await Promise.all([
      Product.countDocuments({}),
      Product.countDocuments({ missingFields: { $size: 0 } }),
      Product.countDocuments({ verificationStatus: 'verified' }),
      Product.countDocuments({ verificationStatus: 'pending' }),
      Product.countDocuments({
        $or: [
          { 'packagingImages.front': null },
          { 'packagingImages.front': '' },
          { 'packagingImages.back': null },
          { 'packagingImages.back': '' },
        ],
      }),
      Product.aggregate([
        { $match: { barcode: /^\d{8,14}$/ } },
        { $group: { _id: '$barcode', count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } },
        { $count: 'count' },
      ]),
      Product.aggregate([
        { $group: { _id: { $ifNull: ['$source', 'unknown'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Scan.find().sort({ createdAt: -1 }).limit(10).populate('productId', 'name productName barcode').lean(),
      DatasetImport.find().sort({ createdAt: -1 }).limit(20).lean(),
    ])
    res.json({
      totalProducts,
      completeProducts,
      incompleteProducts: totalProducts - completeProducts,
      verifiedProducts,
      pendingVerification: pendingProducts,
      missingProductImages: missingImages,
      duplicateBarcodes: duplicates[0]?.count || 0,
      dataSourceDistribution: bySource.map(({ _id, count }) => ({ source: _id, count })),
      recentScans,
      importHistory,
      note: 'Counts describe stored records, including synthetic classroom examples when seeded.',
    })
  } catch (error) { next(error) }
})

app.post('/api/admin/sync-openfoodfacts', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    const limit = Math.min(20, Math.max(1, Number.parseInt(req.body?.limit, 10) || 10))
    const products = await Product.find({ barcode: /^\d{8,14}$/ }).sort({ updatedAt: 1 }).limit(limit)
    const report = { checked: 0, matched: 0, filled: 0, skipped: 0 }
    for (const product of products) {
      report.checked += 1
      const lookup = await findOpenFoodFactsProduct(product.barcode)
      if (!lookup.found || !lookup.name) {
        report.skipped += 1
        continue
      }
      const incoming = normalizeOpenFoodFactsRecord(lookup)
      let changed = false
      for (const field of ['productName', 'brand', 'category', 'packSize', 'countryOfOrigin']) {
        if (!product[field] && incoming[field]) {
          product[field] = incoming[field]
          changed = true
        }
      }
      const images = product.packagingImages?.toObject?.() || {}
      for (const [view, url] of Object.entries(incoming.packagingImages || {})) {
        if (!images[view] && url) {
          images[view] = url
          changed = true
        }
      }
      if (changed) {
        product.packagingImages = images
        product.barcodeInfo = lookup
        product.fieldEvidence.push({
          field: 'Open Food Facts supplement',
          value: { retrievedAt: lookup.retrievedAt },
          source: lookup.source,
          sourceUrl: lookup.sourceUrl,
          capturedAt: new Date(),
        })
        product.missingFields = getMissingFields(product.toObject())
        await product.save()
        report.filled += 1
      }
      report.matched += 1
    }
    res.json({
      ...report,
      notice: 'Only empty fields were supplemented. Open Food Facts is not an independent verification source; existing values were not overwritten.',
    })
  } catch (error) { next(error) }
})

app.get('/api/verification', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    const status = String(req.query.status || 'pending')
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid verification status filter' })
    }
    const submissions = await VerificationSubmission.find({ status })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('productId', 'productName name brand category barcode ingredients allergens nutrition missingFields source sourceUrl packagingImages')
      .populate('submittedBy', 'name email')
      .populate('scanId', 'extractedProduct images processingWarnings')
      .lean()
    res.json({ submissions })
  } catch (error) { next(error) }
})

app.get('/api/p/:code', async (req, res, next) => {
  try {
    const passport = await ProductPassport.findOne({ code: req.params.code, publicStatus: 'active' }).populate('productId')
    if (!passport) return res.status(404).json({ error: 'Unknown passport' })
    res.json(passport)
  } catch (error) { next(error) }
})

app.get('/api/passports/:code/qr', authenticate, async (req, res, next) => {
  try {
    const passport = await ProductPassport.findOne({ code: req.params.code })
    if (!passport) return res.status(404).json({ error: 'Passport not found' })
    const payload = `${config.frontendUrl}/p/${encodeURIComponent(passport.code)}`
    const qr = await QRCode.toDataURL(payload)
    res.json({ code: passport.code, qr })
  } catch (error) { next(error) }
})

app.get('/api/admin/users', authenticate, authorize('admin'), async (_req, res, next) => {
  try {
    const users = await User.find().select('name email role createdAt').sort({ createdAt: -1 })
    res.json(users)
  } catch (error) { next(error) }
})

app.use(notFound)
app.use(errorHandler)

async function start() {
  await connectDatabase()
  app.locals.database = 'connected'
  app.listen(config.port, () => {
    console.log(JSON.stringify({ service: 'packpramaan-backend', port: config.port }))
  })
}

start().catch((error) => {
  console.error(JSON.stringify({ service: 'packpramaan-backend', error: error.message }))
  process.exit(1)
})
