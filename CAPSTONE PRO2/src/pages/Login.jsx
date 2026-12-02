import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function fillClassroomDemo() {
    setEmail('teacher-demo@packpramaan.test')
    setPassword('DemoPackPramaan123!')
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    const result = await login(email, password)
    setSubmitting(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate(location.state?.from || '/app')
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-ink p-10 text-cream lg:flex">
        <Logo light />
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">PackPramaan desk</p>
          <h1 className="mt-3 font-display text-4xl">Three roles. One evidence trail.</h1>
          <p className="mt-4 max-w-md text-cream/65">
            Consumer scans, manufacturer pre-checks a draft, and inspectors review evidence-backed findings.
          </p>
        </div>
        <p className="text-xs text-cream/40">SIH26034 · Legal Metrology (Packaged Commodities) Rules, 2011</p>
      </div>
      <div className="flex items-center justify-center bg-paper px-6 py-12">
        <form onSubmit={submit} className="w-full max-w-md">
          <div className="lg:hidden"><Logo /></div>
          <h2 className="mt-6 font-display text-3xl">Sign in</h2>
          <p className="mt-2 text-sm text-ink-soft">
            No account yet? <Link className="text-forest underline" to="/register">Create one</Link>
          </p>
          <label className="mt-8 block text-xs uppercase tracking-[0.16em] text-ink-soft">Email</label>
          <input
            type="email"
            autoComplete="email"
            className="mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 outline-none focus:border-forest"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label className="mt-4 block text-xs uppercase tracking-[0.16em] text-ink-soft">Password</label>
          <input
            type="password"
            autoComplete="current-password"
            className="mt-1 w-full rounded-xl border border-line bg-cream px-3 py-2.5 outline-none focus:border-forest"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && <p className="mt-3 text-sm text-fail">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="mt-6 w-full rounded-full bg-ink py-3 font-semibold text-cream disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Enter PackPramaan'}
          </button>
          <div className="mt-5 rounded-xl border border-review bg-review/10 p-3 text-sm">
            <p className="font-semibold">Classroom demo account</p>
            <p className="mt-1 text-xs text-ink-soft">Seed the demo dataset from the backend first.</p>
            <button type="button" onClick={fillClassroomDemo} className="mt-2 text-sm font-semibold text-forest underline">
              Fill demo login
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
