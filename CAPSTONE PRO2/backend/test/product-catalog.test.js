import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  normalizeOpenFoodFactsRecord,
  normalizeProductRecord,
  parseCsv,
} from '../src/product-catalog.js'
import { Product } from '../src/models.js'

const sourceUrl = 'https://world.openfoodfacts.org/product/8901000000000'

test('catalog normalization keeps unknown values missing and never imports as verified', () => {
  const product = normalizeProductRecord({
    productName: 'Real example product',
    barcode: '8901000000000',
    source: 'Test source',
    sourceUrl,
    brand: 'Example brand',
    ingredients: ['Wheat flour', 'Salt'],
    verificationStatus: 'verified',
    fssaiVerificationStatus: 'verified',
  })

  assert.equal(product.name, 'Real example product')
  assert.equal(product.verificationStatus, 'pending')
  assert.equal(product.fssaiVerificationStatus, 'not_checked')
  assert.equal(product.mrp, null)
  assert.equal(product.nutrition, null)
  assert.ok(product.missingFields.includes('nutrition'))
  assert.ok(product.fieldEvidence.some((item) => item.field === 'brand'))
})

test('catalog import rejects unidentifiable records and invalid field values', () => {
  assert.throws(() => normalizeProductRecord({
    productName: 'No barcode',
    source: 'A source',
    sourceUrl,
  }), /barcode/)
  assert.throws(() => normalizeProductRecord({
    productName: 'Bad URL',
    barcode: '8901000000000',
    source: 'A source',
    sourceUrl: 'javascript:alert(1)',
  }), /HTTP\(S\)/)
  assert.throws(() => normalizeProductRecord({
    productName: 'Bad nutrition',
    barcode: '8901000000000',
    source: 'A source',
    sourceUrl,
    nutrition: { protein: -1 },
  }), /non-negative/)
})

test('CSV parser supports quoted delimiters and converts normalized import columns', () => {
  const rows = parseCsv([
    'productName,barcode,brand,source,sourceUrl,ingredients,protein,packagingImages.front',
    '"Biscuit, salted",8901000000000,Example,Mendeley,https://example.org/item,"Wheat flour|Salt",7.5,https://example.org/front.jpg',
  ].join('\n'))

  assert.equal(rows[0].productName, 'Biscuit, salted')
  assert.deepEqual(rows[0].ingredients, ['Wheat flour', 'Salt'])
  assert.equal(rows[0].nutrition.protein, 7.5)
  assert.equal(rows[0].packagingImages.front, 'https://example.org/front.jpg')
})

test('Open Food Facts mapping retains actual image links and leaves unavailable label data missing', () => {
  const product = normalizeOpenFoodFactsRecord({
    barcode: '8901000000000',
    name: 'Catalog product',
    sourceUrl,
    sourceLicense: 'Check source terms',
    brands: 'Catalog brand',
    nutrition: { 'proteins_100g': 4.2, 'sodium_100g': 0.3 },
    images: { front: 'https://images.example.org/front.jpg' },
  })

  assert.equal(product.source, 'Open Food Facts')
  assert.equal(product.nutrition.protein, 4.2)
  assert.equal(product.nutrition.sodium, 300)
  assert.equal(product.packagingImages.front, 'https://images.example.org/front.jpg')
  assert.equal(product.packagingImages.back, null)
  assert.equal(product.fssaiLicenseNumber, null)
  assert.equal(product.verificationStatus, 'pending')
})

test('Mongo product model validates explicit nutrition fields without a database connection', async () => {
  const record = normalizeProductRecord({
    productName: 'Validation fixture',
    barcode: '8901000000000',
    source: 'Test source',
    sourceUrl,
    nutrition: { energy: 150, protein: 4.2 },
    nutritionBasis: 'per 100g',
  })
  const product = new Product(record)
  await product.validate()
  assert.equal(product.nutrition.energy, 150)
  assert.equal(product.nutrition.protein, 4.2)

  const invalid = new Product({ ...record, nutrition: { protein: -1 } })
  await assert.rejects(invalid.validate(), /Path `protein`/)
})
