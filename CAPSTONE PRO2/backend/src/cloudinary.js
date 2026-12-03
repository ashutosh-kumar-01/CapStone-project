import { createHash } from 'node:crypto'
import { config } from './config.js'

export function cloudinarySignature(parameters, apiSecret) {
  const serialized = Object.keys(parameters)
    .sort()
    .map((key) => `${key}=${parameters[key]}`)
    .join('&')
  return createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex')
}

export async function uploadProductImage(buffer, mimeType) {
  if (!config.cloudinaryCloudName || !config.cloudinaryApiKey || !config.cloudinaryApiSecret) {
    const error = new Error('Cloudinary credentials are not configured on the backend')
    error.status = 503
    throw error
  }
  const timestamp = Math.floor(Date.now() / 1000)
  const parameters = { folder: 'packpramaan/products', timestamp }
  const form = new FormData()
  form.append('file', new Blob([buffer], { type: mimeType }), 'product-image')
  form.append('api_key', config.cloudinaryApiKey)
  form.append('folder', parameters.folder)
  form.append('timestamp', String(timestamp))
  form.append('signature', cloudinarySignature(parameters, config.cloudinaryApiSecret))

  let response
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudinaryCloudName)}/image/upload`,
      { method: 'POST', body: form, signal: AbortSignal.timeout(30000) },
    )
  } catch {
    const error = new Error('Cloudinary image upload is unavailable')
    error.status = 502
    throw error
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.secure_url || !result?.public_id) {
    const error = new Error('Cloudinary rejected the product image upload')
    error.status = response.status >= 500 ? 502 : 400
    throw error
  }
  return { url: result.secure_url, publicId: result.public_id }
}
