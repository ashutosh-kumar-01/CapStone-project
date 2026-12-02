import sharp from 'sharp'
import zxing from '@zxing/library'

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

  const url = new URL(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`)
  url.searchParams.set(
    'fields',
    'code,product_name,brands,categories,quantity,ingredients_text,allergens,nutriments,manufacturing_places,origins,image_url',
  )

  let response
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': 'PackPramaanAI/0.1 (product label lookup)' },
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

  const result = await response.json()
  if (result.status !== 1 || !result.product) {
    return { found: false, barcode, source: 'Open Food Facts', reason: 'Barcode not found in the catalog.' }
  }

  const product = result.product
  return {
    found: true,
    source: 'Open Food Facts',
    retrievedAt: new Date().toISOString(),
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
    notice: 'Third-party community catalog data; not independently verified and not a compliance determination.',
  }
}
