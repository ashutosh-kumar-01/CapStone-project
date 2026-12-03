import jwt from 'jsonwebtoken'
import { config } from './config.js'
import { AuditLog, User } from './models.js'

export function authenticate(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' })
  }
  try {
    req.auth = jwt.verify(header.slice(7), config.jwtSecret)
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' })
  }
}

export function authorize(...roles) {
  return async (req, res, next) => {
    try {
      const user = await User.findById(req.auth.sub).select('role').lean()
      if (!user || !roles.includes(user.role)) {
        return res.status(403).json({ error: 'Insufficient permissions' })
      }
      req.auth.role = user.role
      next()
    } catch {
      res.status(500).json({ error: 'Authorization check failed' })
    }
  }
}

export function audit(action) {
  return async (req, _res, next) => {
    await AuditLog.create({
      actorId: req.auth?.sub,
      action,
      targetType: req.params?.id ? req.baseUrl : undefined,
      targetId: req.params?.id,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    }).catch(() => {})
    next()
  }
}

export function notFound(req, res) {
  res.status(404).json({ error: 'Not found', path: req.originalUrl })
}

export function errorHandler(error, _req, res, _next) {
  console.error(JSON.stringify({ message: error.message, name: error.name }))
  const status = error.status
    || (error.name === 'ValidationError' || error.name === 'CastError' ? 400 : error.code === 11000 ? 409 : 500)
  res.status(status).json({ error: status === 500 ? 'Internal server error' : error.message })
}
