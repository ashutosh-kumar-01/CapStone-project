import { createContext, useContext, useMemo, useState } from 'react'
import { apiRequest, clearAccessToken, getAccessToken } from '../lib/api'

const AuthContext = createContext(null)
const KEY = 'packpramaan.user'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const token = getAccessToken()
      return token ? JSON.parse(localStorage.getItem(KEY) || 'null') : null
    } catch {
      return null
    }
  })

  const value = useMemo(
    () => ({
      user,
      async login(email, password) {
        try {
          const result = await apiRequest('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          })
          const session = result.user
          localStorage.setItem('packpramaan.token', result.token)
          localStorage.setItem(KEY, JSON.stringify(session))
          setUser(session)
          return { ok: true }
        } catch (error) {
          return { ok: false, error: error.message }
        }
      },
      async register({ name, email, password, role }) {
        try {
          const result = await apiRequest('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ name, email, password, role }),
          })
          const session = result.user
          localStorage.setItem('packpramaan.token', result.token)
          localStorage.setItem(KEY, JSON.stringify(session))
          setUser(session)
          return { ok: true }
        } catch (error) {
          return { ok: false, error: error.message }
        }
      },
      logout() {
        clearAccessToken()
        localStorage.removeItem(KEY)
        setUser(null)
      },
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
