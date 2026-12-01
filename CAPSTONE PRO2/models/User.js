/**
 * Application user model.
 *
 * Keep Clerk's ID in `clerkId` so a local user record can own app data such
 * as scans, roles, and preferences. Persist this object with your chosen
 * database adapter from the `database` folder.
 */
export function createUser({ clerkId, email, name = '', role = 'consumer' }) {
  const user = {
    clerkId: String(clerkId || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    name: String(name).trim(),
    role,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  const errors = validateUser(user)
  if (errors.length) throw new Error(`Invalid user: ${errors.join(', ')}`)
  return user
}

export function validateUser(user) {
  const errors = []
  if (!user?.clerkId) errors.push('clerkId is required')
  if (!user?.email || !/^\S+@\S+\.\S+$/.test(user.email)) errors.push('a valid email is required')
  if (!['consumer', 'manufacturer', 'admin'].includes(user?.role)) errors.push('role is invalid')
  return errors
}
