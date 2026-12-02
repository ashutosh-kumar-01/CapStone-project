import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import zxing from '@zxing/library'
import { decodeBarcode, findOpenFoodFactsProduct } from '../src/barcode.js'

test('barcode decoder reads a product-number QR image', async () => {
  const matrix = new zxing.QRCodeWriter().encode(
    '4006381333931',
    zxing.BarcodeFormat.QR_CODE,
    300,
    300,
    new Map(),
  )
  const width = matrix.getWidth()
  const height = matrix.getHeight()
  const pixels = Buffer.alloc(width * height * 3, 255)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (matrix.get(x, y)) pixels.fill(0, (y * width + x) * 3, (y * width + x) * 3 + 3)
    }
  }
  const image = await sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer()

  assert.deepEqual(await decodeBarcode(image), { value: '4006381333931', format: 'QR_CODE' })
})

test('barcode decoder reports no match for an image without a barcode', async () => {
  const image = await sharp({
    create: { width: 100, height: 100, channels: 3, background: '#ffffff' },
  }).png().toBuffer()

  assert.equal(await decodeBarcode(image), null)
})

test('catalog lookup rejects unsupported barcode input without making a request', async () => {
  const result = await findOpenFoodFactsProduct('not-a-barcode')

  assert.equal(result.found, false)
  assert.equal(result.reason, 'Unsupported barcode format')
})
