import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cloudinarySignature } from '../src/cloudinary.js'

test('Cloudinary signature is stable and orders signed parameters', () => {
  const first = cloudinarySignature({ timestamp: 123, folder: 'packpramaan/products' }, 'test-secret')
  const second = cloudinarySignature({ folder: 'packpramaan/products', timestamp: 123 }, 'test-secret')

  assert.equal(first, second)
  assert.match(first, /^[a-f0-9]{40}$/)
})
