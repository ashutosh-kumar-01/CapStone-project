const baseUrl = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/$/, '')

export function getAccessToken() {
  return localStorage.getItem('packpramaan.token')
}

export function clearAccessToken() {
  localStorage.removeItem('packpramaan.token')
}

export async function apiRequest(path, options = {}) {
  if (!baseUrl) {
    throw new Error('VITE_BACKEND_URL is not configured.')
  }

  const headers = new Headers(options.headers || {})
  const token = getAccessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response
  try {
    response = await fetch(`${baseUrl}${path}`, { ...options, headers })
  } catch {
    throw new Error('The PackPramaan backend is unavailable.')
  }

  const contentType = response.headers.get('content-type') || ''
  const body = contentType.includes('application/json') ? await response.json() : await response.text()
  if (!response.ok) {
    const message = typeof body === 'object' ? body.error : body
    throw new Error(message || `Request failed with status ${response.status}.`)
  }
  return body
}
