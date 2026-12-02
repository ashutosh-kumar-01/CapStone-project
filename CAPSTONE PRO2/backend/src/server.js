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
import { Product, ProductPassport, Scan, User } from './models.js'
import { authenticate, authorize, audit, errorHandler, notFound } from './middleware.js'
import { extractProductFields } from './gemini.js'
import { decodeBarcode, findOpenFoodFactsProduct } from './barcode.js'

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

app.use(helmet())
app.use(cors({ origin: config.frontendUrl, credentials: true }))
app.use(express.json({ limit: '1mb' }))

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
    const product = await findOpenFoodFactsProduct(barcode)
    res.json(product)
  } catch (error) { next(error) }
})

app.post('/api/scans/process', authenticate, upload.array('images', 4), async (req, res, next) => {
  const storedPaths = []
  let createdProduct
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
      barcodeLookup = await findOpenFoodFactsProduct(barcode.value)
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

    const extractedName = extractedProduct.productName.value
    const barcodeNumber = barcode && /^\d{8,14}$/.test(barcode.value) ? barcode.value : null
    const name = extractedName || barcodeLookup?.name || 'Unidentified packaged product'
    const productData = {
      name,
      brand: extractedProduct.brand.value || barcodeLookup?.brands || null,
      category: extractedProduct.category.value || barcodeLookup?.categories || null,
      barcode: barcodeNumber,
      barcodeInfo: barcodeLookup,
      manufacturer: extractedProduct.manufacturerOrPacker.value || null,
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
      nutrition: extractedProduct.nutrition,
      ingredients: extractedProduct.ingredients.value || [],
      allergens: extractedProduct.allergenDeclaration.value
        ? [extractedProduct.allergenDeclaration.value]
        : [],
      extractionSource: ocrAvailable ? 'PaddleOCR + Gemini multimodal' : 'Gemini multimodal (OCR unavailable)',
      ownerId: req.auth.sub,
    }
    createdProduct = await Product.create(productData)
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
    if (createdProduct) await Product.deleteOne({ _id: createdProduct._id }).catch(() => {})
    next(error)
  }
})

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
