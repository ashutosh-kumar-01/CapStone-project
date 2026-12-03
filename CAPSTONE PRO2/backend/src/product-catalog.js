const NUTRIENTS = [
  'energy',
  'protein',
  'carbohydrates',
  'totalSugar',
  'addedSugar',
  'totalFat',
  'saturatedFat',
  'transFat',
  'sodium',
  'fibre',
]

const REQUIRED_MISSING_FIELDS = [
  'brand',
  'category',
  'subCategory',
  'description',
  'packSize',
  'unit',
  'mrp',
  'manufacturer',
  'countryOfOrigin',
  'ingredients',
  'nutrition',
  'nutritionBasis',
  'fssaiLicenseNumber',
  'packagingImages.front',
  'packagingImages.back',
  'packagingImages.ingredients',
  'packagingImages.nutrition',
  'packagingImages.barcode',
]

function isHttpUrl(value) {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

function parseNutrition(value) {
  if (value == null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('nutrition must be an object or null')
  }
  const nutrition = {}
  for (const key of NUTRIENTS) {
    const amount = value[key]
    if (amount == null || amount === '') {
      nutrition[key] = null
    } else if (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) {
      nutrition[key] = amount
    } else {
      throw new Error(`nutrition.${key} must be a non-negative number or null`)
    }
  }
  return nutrition
}

function parseImageUrls(value) {
  const images = {}
  for (const key of ['front', 'back', 'ingredients', 'nutrition', 'barcode']) {
    const url = value?.[key]
    if (url != null && url !== '' && !isHttpUrl(url)) {
      throw new Error(`packagingImages.${key} must be an HTTP(S) URL`)
    }
    images[key] = url || null
  }
  return images
}

function parseStringList(value, field) {
  if (value == null || value === '') return []
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item.length > 500)) {
    throw new Error(`${field} must be an array of strings`)
  }
  return value.map((item) => item.trim()).filter(Boolean)
}

function parseCsvRecord(row) {
  const record = { ...row }
  for (const field of ['nutrition', 'packagingImages', 'fieldEvidence', 'fields']) {
    if (typeof record[field] === 'string' && record[field].trim()) {
      try {
        record[field] = JSON.parse(record[field])
      } catch {
        throw new Error(`${field} must contain valid JSON in CSV`)
      }
    }
  }
  for (const field of ['ingredients', 'additives', 'allergens']) {
    if (typeof record[field] === 'string') {
      try {
        record[field] = record[field].trim().startsWith('[')
          ? JSON.parse(record[field])
          : record[field].split('|').map((item) => item.trim()).filter(Boolean)
      } catch {
        throw new Error(`${field} must be pipe-delimited or a JSON array in CSV`)
      }
    }
  }
  if (typeof record.mrp === 'string' && record.mrp.trim()) record.mrp = Number(record.mrp)
  if (typeof record.nutrition !== 'object' || Array.isArray(record.nutrition)) {
    const nutrition = {}
    let hasNutrition = false
    for (const nutrient of NUTRIENTS) {
      if (typeof record[nutrient] === 'string' && record[nutrient].trim()) {
        nutrition[nutrient] = Number(record[nutrient])
        hasNutrition = true
      }
    }
    if (hasNutrition) record.nutrition = nutrition
  }
  if (typeof record.packagingImages !== 'object' || Array.isArray(record.packagingImages)) {
    const images = {}
    for (const view of ['front', 'back', 'ingredients', 'nutrition', 'barcode']) {
      if (record[`packagingImages.${view}`]) images[view] = record[`packagingImages.${view}`]
    }
    if (Object.keys(images).length) record.packagingImages = images
  }
  return record
}

export function getMissingFields(product) {
  return REQUIRED_MISSING_FIELDS.filter((field) => {
    const value = field.split('.').reduce((result, part) => result?.[part], product)
    return value == null || value === '' || (Array.isArray(value) && value.length === 0)
  }).concat(
    NUTRIENTS.filter((key) => product.nutrition?.[key] == null).map((key) => `nutrition.${key}`),
    product.ingredients?.length ? [] : ['ingredients'],
    product.additives?.length ? [] : ['additives'],
    product.allergens?.length ? [] : ['allergens'],
  ).filter((field, index, list) => list.indexOf(field) === index)
}

export function normalizeProductRecord(input, { allowMissingSource = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Each product must be a JSON object')
  }
  const rawName = input.productName ?? input.name
  if (typeof rawName !== 'string') throw new Error('productName must be a string')
  if (typeof input.barcode !== 'string') throw new Error('barcode must be a string to preserve leading zeroes')
  const productName = rawName.trim()
  const barcode = input.barcode.trim()
  const source = typeof input.source === 'string' ? input.source.trim() : ''
  const sourceUrl = typeof input.sourceUrl === 'string' ? input.sourceUrl.trim() : ''
  if (!productName || productName.length > 240) {
    throw new Error('productName is required and must be 240 characters or fewer')
  }
  if (!/^\d{8,14}$/.test(barcode)) {
    throw new Error('A real 8–14 digit barcode is required')
  }
  if (!source && !allowMissingSource) throw new Error('source is required')
  if (sourceUrl && !isHttpUrl(sourceUrl)) throw new Error('sourceUrl must be an HTTP(S) URL')
  if (!sourceUrl && !allowMissingSource) throw new Error('sourceUrl is required')

  const nutrition = parseNutrition(input.nutrition)
  const packagingImages = parseImageUrls(input.packagingImages)
  const ingredients = parseStringList(input.ingredients, 'ingredients')
  const additives = parseStringList(input.additives, 'additives')
  const allergens = parseStringList(input.allergens, 'allergens')
  for (const [field, value, maxLength] of [
    ['source', source, 120],
    ['brand', input.brand, 160],
    ['category', input.category, 120],
    ['subCategory', input.subCategory, 120],
    ['manufacturer', input.manufacturer, 240],
    ['packSize', input.packSize, 100],
    ['unit', input.unit, 30],
    ['description', input.description, 2000],
    ['countryOfOrigin', input.countryOfOrigin, 120],
    ['manufacturingDate', input.manufacturingDate, 80],
    ['expiryDate', input.expiryDate, 80],
    ['nutritionBasis', input.nutritionBasis, 100],
    ['fssaiLicenseNumber', input.fssaiLicenseNumber, 100],
    ['sourceLicense', input.sourceLicense, 500],
    ['sku', input.sku, 120],
  ]) {
    if (value != null && typeof value !== 'string') throw new Error(`${field} must be a string or null`)
    if (typeof value === 'string' && value.length > maxLength) throw new Error(`${field} exceeds ${maxLength} characters`)
  }
  if (input.fieldEvidence != null && (!Array.isArray(input.fieldEvidence) || input.fieldEvidence.length > 200)) {
    throw new Error('fieldEvidence must be an array with no more than 200 entries')
  }
  if (input.fieldEvidence?.some((item) => !item || typeof item !== 'object' || Array.isArray(item)
    || typeof item.field !== 'string' || !item.field.trim() || item.field.length > 120)) {
    throw new Error('Each fieldEvidence entry must name a field')
  }
  const fieldEvidence = (input.fieldEvidence || []).map((item) => {
    if (item.source != null && typeof item.source !== 'string') throw new Error('fieldEvidence.source must be a string')
    if (item.sourceUrl != null && !isHttpUrl(item.sourceUrl)) {
      throw new Error('fieldEvidence.sourceUrl must be an HTTP(S) URL')
    }
    const capturedAt = item.capturedAt ? new Date(item.capturedAt) : new Date()
    if (!Number.isFinite(capturedAt.getTime())) throw new Error('fieldEvidence.capturedAt must be a valid date')
    return {
      field: item.field.trim(),
      value: item.value,
      source: item.source || source,
      sourceUrl: item.sourceUrl || sourceUrl || null,
      evidence: typeof item.evidence === 'string' ? item.evidence.slice(0, 2000) : undefined,
      capturedAt,
    }
  })

  const product = {
    name: productName,
    productName,
    barcode,
    sku: input.sku ? input.sku.trim() : undefined,
    brand: input.brand || null,
    category: input.category || null,
    subCategory: input.subCategory || null,
    description: input.description || null,
    packSize: input.packSize || null,
    unit: input.unit || null,
    mrp: input.mrp == null || input.mrp === '' ? null : Number(input.mrp),
    manufacturer: input.manufacturer || null,
    countryOfOrigin: input.countryOfOrigin || null,
    manufacturingDate: input.manufacturingDate || null,
    expiryDate: input.expiryDate || null,
    ingredients,
    additives,
    allergens,
    nutrition,
    fssaiLicenseNumber: input.fssaiLicenseNumber || null,
    fssaiVerificationStatus: 'not_checked',
    packagingImages,
    source: source || 'Open Food Facts',
    sourceUrl: sourceUrl || null,
    sourceLicense: input.sourceLicense || null,
    fieldEvidence,
    verificationStatus: 'pending',
    missingFields: [],
    lastVerifiedAt: null,
    fields: input.fields && typeof input.fields === 'object' && !Array.isArray(input.fields)
      ? input.fields
      : {},
    nutritionBasis: input.nutritionBasis || null,
    extractionSource: input.extractionSource || source || 'Open Food Facts',
  }
  if (product.mrp != null && (!Number.isFinite(product.mrp) || product.mrp < 0)) {
    throw new Error('mrp must be a non-negative number or null')
  }
  product.missingFields = getMissingFields(product)

  if (product.fieldEvidence.length === 0 && product.sourceUrl) {
    for (const [field, value] of Object.entries(product)) {
      if (value != null && !['fieldEvidence', 'missingFields'].includes(field)) {
        product.fieldEvidence.push({
          field,
          value,
          source: product.source,
          sourceUrl: product.sourceUrl,
          capturedAt: new Date(),
        })
      }
    }
  }
  return product
}

export function parseCsv(text) {
  if (typeof text !== 'string' || text.length > 5_000_000) {
    throw new Error('CSV content must be a string no larger than 5 MB')
  }
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (character === '"') {
        quoted = false
      } else {
        cell += character
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true
    } else if (character === ',') {
      row.push(cell)
      cell = ''
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell)
      cell = ''
      if (row.some((value) => value !== '')) rows.push(row)
      row = []
    } else {
      cell += character
    }
  }
  if (quoted) throw new Error('CSV contains an unterminated quoted field')
  row.push(cell)
  if (row.some((value) => value !== '')) rows.push(row)
  if (rows.length < 2) throw new Error('CSV must contain a header and at least one product')
  const headers = rows[0].map((header, index) => (index === 0 ? header.replace(/^\uFEFF/, '') : header).trim())
  if (headers.some((header) => !header)) throw new Error('CSV headers must not be empty')
  return rows.slice(1).map((values) => Object.fromEntries(
    headers.map((header, index) => [header, values[index] ?? '']),
  )).map(parseCsvRecord)
}

export function normalizeOpenFoodFactsRecord(lookup) {
  const rawNutrition = lookup.nutrition || {}
  const readNumber = (...keys) => {
    for (const key of keys) {
      const rawValue = rawNutrition[key]
      const value = Number(rawValue)
      if (rawValue !== undefined && rawValue !== null && rawValue !== '' && Number.isFinite(value)) return value
    }
    return null
  }
  const sodiumGrams = readNumber('sodium_100g')
  const nutrientValues = {
    energy: readNumber('energy-kcal_100g'),
    protein: readNumber('proteins_100g'),
    carbohydrates: readNumber('carbohydrates_100g'),
    totalSugar: readNumber('sugars_100g'),
    addedSugar: null,
    totalFat: readNumber('fat_100g'),
    saturatedFat: readNumber('saturated-fat_100g'),
    transFat: readNumber('trans-fat_100g'),
    sodium: sodiumGrams == null ? null : sodiumGrams * 1000,
    fibre: readNumber('fiber_100g'),
  }
  const hasNutrition = Object.values(nutrientValues).some((value) => value != null)
  const ingredientsText = lookup.ingredients || null
  return normalizeProductRecord({
    productName: lookup.name,
    barcode: lookup.barcode,
    brand: lookup.brands,
    category: lookup.categories,
    packSize: lookup.quantity,
    manufacturer: null,
    countryOfOrigin: lookup.origins,
    ingredients: [],
    allergens: lookup.allergens ? [lookup.allergens] : [],
    nutrition: hasNutrition ? nutrientValues : null,
    nutritionBasis: hasNutrition ? 'per 100g' : null,
    packagingImages: lookup.images,
    source: 'Open Food Facts',
    sourceUrl: lookup.sourceUrl,
    sourceLicense: lookup.sourceLicense,
    fields: ingredientsText ? { ingredientsText } : {},
  })
}

export { NUTRIENTS }
