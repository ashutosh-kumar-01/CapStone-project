import { useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  FileBarChart,
  PackageCheck,
  Search,
  Shield,
  Users,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import { ANALYTICS, DEMO_USERS, PRODUCTS, RULES, SCANS, productById } from '../data/mock'
import { formatDate } from '../lib/utils'

const ROLE_OPTIONS = ['all', 'consumer', 'manufacturer', 'admin']

export default function Admin() {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')

  const users = useMemo(
    () =>
      DEMO_USERS.filter((account) => {
        const matchesRole = roleFilter === 'all' || account.role === roleFilter
        const searchText = `${account.name} ${account.email}`.toLowerCase()
        return matchesRole && searchText.includes(query.trim().toLowerCase())
      }),
    [query, roleFilter],
  )

  if (user?.role !== 'admin') return <Navigate to="/app" replace />

  const overview = [
    { label: 'Scans this month', value: ANALYTICS.scansThisMonth, icon: Activity },
    { label: 'User accounts', value: DEMO_USERS.length, icon: Users },
    { label: 'Products tracked', value: PRODUCTS.length, icon: PackageCheck },
    { label: 'Active rules', value: RULES.length, icon: BookOpen },
  ]
  const outcomes = [
    { label: 'Passed', value: ANALYTICS.passRate, status: 'pass' },
    { label: 'Needs review', value: ANALYTICS.reviewRate, status: 'review' },
    { label: 'Failed', value: ANALYTICS.failRate, status: 'fail' },
  ]
  const healthMetrics = [
    { label: 'OCR accuracy', value: ANALYTICS.ocrAccuracy, unit: '%' },
    { label: 'Field precision', value: ANALYTICS.fieldPrecision, unit: '%' },
    { label: 'Rule recall', value: ANALYTICS.ruleRecall, unit: '%' },
  ]

  return (
    <div>
      <PageHeader
        kicker="Administration"
        title="Admin panel"
        subtitle="Monitor platform activity, review scan outcomes, and browse the demo accounts. Metrics and records are sample data."
      />

      <section aria-label="Platform overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overview.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-line bg-cream p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.16em] text-ink-soft">{label}</p>
              <Icon size={17} className="text-forest" aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-3xl">{value}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
        <section className="rounded-3xl border border-line bg-cream p-5 sm:p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-ink-soft">Quality snapshot</p>
              <h2 className="mt-1 font-display text-2xl">Scan outcomes</h2>
            </div>
            <Shield size={20} className="text-forest" aria-hidden="true" />
          </div>
          <div className="space-y-5">
            {outcomes.map(({ label, value, status }) => (
              <div key={status}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <StatusBadge status={status} />
                  <span className="text-sm font-semibold">{value}%</span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-paper-2"
                  role="progressbar"
                  aria-label={label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={value}
                >
                  <div
                    className={`h-full rounded-full ${
                      status === 'pass' ? 'bg-pass' : status === 'review' ? 'bg-review' : 'bg-fail'
                    }`}
                    style={{ width: `${value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-ink-soft">
            Average scan processing time: {ANALYTICS.avgLatencySec} seconds
          </p>
        </section>

        <section className="rounded-3xl border border-line bg-ink p-5 text-cream sm:p-6">
          <div className="mb-5">
            <p className="text-[11px] uppercase tracking-[0.18em] text-gold">Service indicators</p>
            <h2 className="mt-1 font-display text-2xl">Pipeline health</h2>
          </div>
          <ul className="space-y-4">
            {healthMetrics.map(({ label, value, unit }) => (
              <li key={label} className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-sm text-cream/70">{label}</span>
                <span className="font-semibold text-gold">{value}{unit}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Link
              to="/app/reports"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm hover:bg-white/15"
            >
              <FileBarChart size={15} /> Reports
            </Link>
            <Link
              to="/app/rules"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm hover:bg-white/15"
            >
              <BookOpen size={15} /> Rule library
            </Link>
          </div>
        </section>
      </div>

      <section className="mt-6 overflow-hidden rounded-3xl border border-line bg-cream">
        <div className="flex flex-wrap items-end justify-between gap-3 p-5 sm:p-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-ink-soft">Latest activity</p>
            <h2 className="mt-1 font-display text-2xl">Recent scans</h2>
          </div>
          <Link to="/app/history" className="inline-flex items-center gap-1 text-sm font-medium text-forest">
            View scan history <ArrowUpRight size={15} />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-paper text-[11px] uppercase tracking-[0.14em] text-ink-soft">
              <tr>
                <th className="px-5 py-3 font-semibold">Product / scan</th>
                <th className="px-5 py-3 font-semibold">Submitted by</th>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Outcome</th>
              </tr>
            </thead>
            <tbody>
              {SCANS.map((scan) => {
                const product = productById(scan.productId)
                return (
                  <tr key={scan.id} className="border-t border-line">
                    <td className="px-5 py-4">
                      <Link to={`/app/scans/${scan.id}`} className="font-semibold hover:text-forest">
                        {product.name}
                      </Link>
                      <p className="mt-1 text-xs text-ink-soft">{scan.id} · {scan.summary}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p>{scan.actor}</p>
                      <p className="mt-1 text-xs capitalize text-ink-soft">{scan.role}</p>
                    </td>
                    <td className="px-5 py-4 text-ink-soft">{formatDate(scan.createdAt)}</td>
                    <td className="px-5 py-4"><StatusBadge status={product.status} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-line bg-cream p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-ink-soft">Access overview</p>
            <h2 className="mt-1 font-display text-2xl">User accounts</h2>
          </div>
          <p className="text-sm text-ink-soft">{users.length} of {DEMO_USERS.length} accounts</p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
          <label className="relative block">
            <span className="sr-only">Search accounts</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or email"
              className="w-full rounded-xl border border-line bg-paper px-10 py-2.5 text-sm outline-none focus:border-forest"
            />
          </label>
          <label>
            <span className="sr-only">Filter by role</span>
            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              className="w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm capitalize outline-none focus:border-forest"
            >
              {ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>{role === 'all' ? 'All roles' : role}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 divide-y divide-line">
          {users.map(({ id, name, email, role }) => (
            <div key={id} className="flex flex-wrap items-center justify-between gap-2 py-4">
              <div>
                <p className="font-semibold">{name}</p>
                <p className="mt-1 text-sm text-ink-soft">{email}</p>
              </div>
              <span className="rounded-full border border-line px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest">
                {role}
              </span>
            </div>
          ))}
          {users.length === 0 && (
            <p className="py-8 text-center text-sm text-ink-soft">No accounts match your search.</p>
          )}
        </div>
      </section>
    </div>
  )
}
