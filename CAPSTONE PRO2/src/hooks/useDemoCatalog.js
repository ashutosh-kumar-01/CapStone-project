import { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'

export default function useDemoCatalog() {
  const [catalog, setCatalog] = useState({ products: [], scans: [], notice: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/api/demo/catalog')
      .then((result) => {
        if (active) setCatalog(result)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return { catalog, loading, error }
}
