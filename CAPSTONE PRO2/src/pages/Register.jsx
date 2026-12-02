import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useAuth } from '../context/AuthContext'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('consumer')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    const result = await register({ name, email, password, role })
    setSubmitting(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate('/app')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl border border-line bg-cream p-8">
        <Logo />
        <h1 className="mt-6 font-display text-3xl">Create a desk login</h1>
        <p className="mt-2 text-sm text-ink-soft">Create a server-backed account.</p>
        <label className="mt-6 block text-xs uppercase tracking-[0.16em] text-ink-soft">Name</label>
        <input
          className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2.5"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <label className="mt-4 block text-xs uppercase tracking-[0.16em] text-ink-soft">Email</label>
        <input
          type="email"
          autoComplete="email"
          className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2.5"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <label className="mt-4 block text-xs uppercase tracking-[0.16em] text-ink-soft">Password</label>
        <input
          type="password"
          autoComplete="new-password"
          className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2.5"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <label className="mt-4 block text-xs uppercase tracking-[0.16em] text-ink-soft">Role</label>
        <select
          className="mt-1 w-full rounded-xl border border-line bg-paper px-3 py-2.5"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          <option value="consumer">Consumer</option>
          <option value="manufacturer">Manufacturer / packaging</option>
        </select>
        {error && <p className="mt-3 text-sm text-fail">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="mt-6 w-full rounded-full bg-ink py-3 font-semibold text-cream disabled:opacity-60"
        >
          {submitting ? 'Creating...' : 'Continue'}
        </button>
        <p className="mt-4 text-center text-sm text-ink-soft">
          Already have an account? <Link className="text-forest underline" to="/login">Sign in</Link>
        </p>
      </form>
    </div>
  )
}
