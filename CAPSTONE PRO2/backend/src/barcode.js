import sharp from 'sharp'
import zxing from '@zxing/library'
import { config } from './config.js'

const cache = new Map()
const CACHE_TTL_MS = 5 * 60 * 1000
let nextRequestAt = 0

const {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatOneDReader,
  QRCodeReader,
  RGBLuminanceSource,
} = zxing

export async function decodeBarcode(buffer) {
  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const bitmap = new BinaryBitmap(new HybridBinarizer(
    new RGBLuminanceSource(data, info.width, info.height),
  ))
  const hints = new Map([
    [DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
    ]],
    [DecodeHintType.TRY_HARDER, true],
  ])
  const readers = [new MultiFormatOneDReader(hints), new QRCodeReader()]
  try {
    for (const reader of readers) {
      try {
        const result = reader.decode(bitmap, hints)
        const format = result.getBarcodeFormat()
        return { value: result.getText(), format: BarcodeFormat[format] || String(format) }
      } catch (error) {
        if (!['NotFoundException', 'ChecksumException', 'FormatException'].includes(error?.name)) {
          throw error
        }
      }
    }
    return null
  } finally {
    readers.forEach((reader) => reader.reset())
  }
}

export async function findOpenFoodFactsProduct(barcode) {
  if (!/^\d{8,14}$/.test(barcode)) {
    return { found: false, barcode, source: 'Open Food Facts', reason: 'Unsupported barcode format' }
  }

  const cached = cache.get(barcode)
  if (cached && cached.expiresAt > Date.now()) return structuredClone(cached.result)

  const url = new URL(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`)
  url.searchParams.set(
    'fields',
    'code,product_name,brands,categories,quantity,ingredients_text,allergens,nutriments,manufacturing_places,origins,image_url,image_front_url,image_back_url,image_ingredients_url,image_nutrition_url',
  )

  let response
  try {
    const now = Date.now()
    const requestAt = Math.max(now, nextRequestAt)
    nextRequestAt = requestAt + 1000
    if (requestAt > now) await new Promise((resolve) => setTimeout(resolve, requestAt - now))
    response = await fetch(url, {
      headers: { 'User-Agent': config.openFoodFactsUserAgent },
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    return {
      found: false,
      barcode,
      source: 'Open Food Facts',
      reason: 'Product lookup service is unavailable; label extraction can continue.',
    }
  }

  if (!response.ok) {
    return {
      found: false,
      barcode,
      source: 'Open Food Facts',
      reason: `Product lookup returned HTTP ${response.status}.`,
    }
  }

  let result
  try {
    result = await response.json()
  } catch {
    return {
      found: false,
      barcode,
      source: 'Open Food Facts',
      reason: 'Product lookup returned an invalid response.',
    }
  }
  if (!result || typeof result !== 'object' || result.status !== 1
    || !result.product || typeof result.product !== 'object') {
    return { found: false, barcode, source: 'Open Food Facts', reason: 'Barcode not found in the catalog.' }
  }

  const product = result.product
  const sourceUrl = `https://world.openfoodfacts.org/product/${encodeURIComponent(product.code || barcode)}`
  const normalized = {
    found: true,
    source: 'Open Food Facts',
    retrievedAt: new Date().toISOString(),
    sourceUrl,
    sourceLicense: 'License details are not present in the product response; review Open Food Facts database and image terms before reuse.',
    barcode: product.code || barcode,
    name: product.product_name || null,
    brands: product.brands || null,
    categories: product.categories || null,
    quantity: product.quantity || null,
    ingredients: product.ingredients_text || null,
    allergens: product.allergens || null,
    nutrition: product.nutriments || null,
    manufacturingPlaces: product.manufacturing_places || null,
    origins: product.origins || null,
    imageUrl: product.image_url || null,
    images: {
      front: product.image_front_url || null,
      back: product.image_back_url || null,
      ingredients: product.image_ingredients_url || null,
      nutrition: product.image_nutrition_url || null,
      barcode: null,
    },
    notice: 'Third-party community catalog data; not independently verified and not a compliance determination.',
  }
  if (cache.size >= 1000) cache.delete(cache.keys().next().value)
  cache.set(barcode, { result: normalized, expiresAt: Date.now() + CACHE_TTL_MS })
  return structuredClone(normalized)
}
