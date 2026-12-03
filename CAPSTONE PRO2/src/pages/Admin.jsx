import { useEffect, useMemo, useState } from 'react'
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
import { apiRequest } from '../lib/api'
import { formatDate } from '../lib/utils'

const ROLE_OPTIONS = ['all', 'consumer', 'manufacturer', 'admin']

export default function Admin() {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [datasetStats, setDatasetStats] = useState(null)
  const [datasetError, setDatasetError] = useState('')
  const [datasetLoading, setDatasetLoading] = useState(true)
  const [verificationQueue, setVerificationQueue] = useState([])
  const [verificationError, setVerificationError] = useState('')
  const [reviewingId, setReviewingId] = useState('')
  const [correctionDraft, setCorrectionDraft] = useState({})
  const [imageView, setImageView] = useState({})
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const [importResult, setImportResult] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest('/api/admin/dataset-stats'),
      apiRequest('/api/verification?status=pending'),
    ])
      .then(([stats, queue]) => {
        if (active) {
          setDatasetStats(stats)
          setVerificationQueue(queue.submissions)
          setDatasetError('')
        }
      })
      .catch((error) => {
        if (active) setDatasetError(error.message)
      })
      .finally(() => {
        if (active) setDatasetLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function importDataset(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImporting(true)
    setImportError('')
    setImportResult(null)
    try {
      const contents = await file.text()
      const isJson = file.name.toLowerCase().endsWith('.json')
      const body = isJson
        ? { records: JSON.parse(contents) }
        : { csv: contents, source: file.name }
      const result = await apiRequest('/api/products/bulk-import', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      setImportResult(result)
      await refreshDataset()
    } catch (error) {
      setImportError(error.message)
    } finally {
      setImporting(false)
    }
  }

  async function refreshDataset() {
    const [stats, queue] = await Promise.all([
      apiRequest('/api/admin/dataset-stats'),
      apiRequest('/api/verification?status=pending'),
    ])
    setDatasetStats(stats)
    setVerificationQueue(queue.submissions)
    setDatasetError('')
  }

  async function saveCorrection(submission) {
    const product = submission.productId
    if (!product?._id) return
    const values = correctionDraft[product._id] || {}
    setReviewingId(String(submission._id))
    setVerificationError('')
    try {
      await apiRequest(`/api/products/${product._id}`, {
        method: 'PATCH',
        body: JSON.stringify(values),
      })
      await refreshDataset()
    } catch (error) {
      setVerificationError(error.message)
    } finally {
      setReviewingId('')
    }
  }

  async function reviewSubmission(submission, status) {
    setReviewingId(String(submission._id))
    setVerificationError('')
    try {
      await apiRequest(`/api/verification/${submission._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          reviewNote: status === 'approved' ? 'Reviewed by an administrator.' : 'Rejected during administrator review.',
        }),
      })
      await refreshDataset()
    } catch (error) {
      setVerificationError(error.message)
    } finally {
      setReviewingId('')
    }
  }

  async function uploadMissingImage(productId, view, file) {
    if (!file) return
    const form = new FormData()
    form.append('productId', productId)
    form.append('views', view)
    form.append('images', file, file.name)
    setVerificationError('')
    setReviewingId(productId)
    try {
      await apiRequest('/api/products/upload-images', { method: 'POST', body: form })
      await refreshDataset()
    } catch (error) {
      setVerificationError(error.message)
    } finally {
      setReviewingId('')
    }
  }

  function updateCorrection(productId, field, value, product) {
    setCorrectionDraft((current) => ({
      ...current,
      [productId]: {
        productName: product.productName || product.name || '',
        brand: product.brand || '',
        category: product.category || '',
        ...(current[productId] || {}),
        [field]: value,
      },
    }))
  }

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
        subtitle="Product dataset totals and imports use the live backend; legacy activity metrics, scans, and demo accounts remain sample data."
      />

      <section aria-label="Product dataset administration" className="mb-6 rounded-3xl border border-line bg-cream p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-ink-soft">Live catalog</p>
            <h2 className="mt-1 font-display text-2xl">Product dataset</h2>
            <p className="mt-1 max-w-2xl text-sm text-ink-soft">
              Imports require a real barcode, product-specific source URL, and provenance. Imported items remain pending verification.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center justify-center rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-cream">
            {importing ? 'Importing…' : 'Import CSV / JSON'}
            <input
              type="file"
              accept=".csv,.json,application/json,text/csv"
              className="sr-only"
              disabled={importing}
              onChange={importDataset}
            />
          </label>
        </div>
        {datasetLoading && <p role="status" className="mt-5 text-sm text-ink-soft">Loading live dataset statistics…</p>}
        {datasetError && <p role="alert" className="mt-5 rounded-xl bg-fail/10 p-3 text-sm text-fail">{datasetError}</p>}
        {importError && <p role="alert" className="mt-3 rounded-xl bg-fail/10 p-3 text-sm text-fail">{importError}</p>}
        {importResult && (
          <div role="status" className="mt-3 rounded-xl border border-line p-3 text-sm">
            <p>Import complete: {importResult.inserted} inserted, {importResult.skipped} skipped from {importResult.received} rows.</p>
            {importResult.errors?.length > 0 && (
              <ul className="mt-2 list-inside list-disc text-xs text-ink-soft">
                {importResult.errors.slice(0, 5).map((item, index) => (
                  <li key={`${item.row}-${index}`}>Row {item.row}: {item.reason}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {datasetStats && (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Total products', datasetStats.totalProducts],
                ['Complete records', datasetStats.completeProducts],
                ['Incomplete records', datasetStats.incompleteProducts],
                ['Verified records', datasetStats.verifiedProducts],
                ['Pending verification', datasetStats.pendingVerification],
                ['Missing images', datasetStats.missingProductImages],
                ['Duplicate barcodes', datasetStats.duplicateBarcodes],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-line bg-paper p-4">
                  <p className="text-xs text-ink-soft">{label}</p>
                  <p className="mt-1 font-display text-2xl">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div>
                <h3 className="font-semibold">Source distribution</h3>
                {datasetStats.dataSourceDistribution.length ? (
                  <ul className="mt-2 space-y-1 text-sm">
                    {datasetStats.dataSourceDistribution.map(({ source, count }) => (
                      <li key={source} className="flex justify-between gap-3">
                        <span>{source}</span><span className="text-ink-soft">{count}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-ink-soft">No sourced product records yet.</p>}
              </div>
              <div>
                <h3 className="font-semibold">Recent imports</h3>
                {datasetStats.importHistory.length ? (
                  <ul className="mt-2 space-y-2 text-sm">
                    {datasetStats.importHistory.slice(0, 5).map((item) => (
                      <li key={item._id} className="flex justify-between gap-3">
                        <span>{item.source}</span>
                        <span className="text-ink-soft">{item.inserted} added · {formatDate(item.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-ink-soft">No imports have been recorded.</p>}
              </div>
            </div>
            <p className="mt-4 text-xs text-ink-soft">{datasetStats.note}</p>
          </>
        )}
      </section>

      <section aria-label="Product verification queue" className="mb-6 rounded-3xl border border-line bg-cream p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-ink-soft">Human review</p>
            <h2 className="mt-1 font-display text-2xl">Product verification queue</h2>
          </div>
          <span className="text-sm text-ink-soft">{verificationQueue.length} pending submissions</span>
        </div>
        {verificationError && <p role="alert" className="mt-3 rounded-xl bg-fail/10 p-3 text-sm text-fail">{verificationError}</p>}
        {verificationQueue.length === 0 ? (
          <p className="mt-4 rounded-xl border border-line p-4 text-sm text-ink-soft">
            No pending product submissions. New image scans are queued for human review.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {verificationQueue.map((submission) => {
              const product = submission.productId
              if (!product || typeof product !== 'object') return null
              const correction = correctionDraft[product._id] || {}
              const busy = reviewingId === String(submission._id) || reviewingId === String(product._id)
              return (
                <article key={submission._id} className="rounded-2xl border border-line bg-paper p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{product.productName || product.name || 'Unnamed record'}</h3>
                      <p className="mt-1 text-xs text-ink-soft">
                        Barcode: {product.barcode || 'missing'} · Source: {product.source || 'not listed'} · Submitted {formatDate(submission.createdAt)}
                      </p>
                      <p className="mt-1 text-xs text-ink-soft">
                        Missing fields: {product.missingFields?.length ? product.missingFields.join(', ') : 'none recorded'}
                      </p>
                    </div>
                    <span className="rounded-full border border-review px-3 py-1 text-xs font-semibold text-review">Pending</span>
                  </div>
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-medium">View OCR and Gemini extraction evidence</summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-cream p-3 text-xs">
                      {JSON.stringify(submission.scanId?.extractedProduct || submission.evidence, null, 2)}
                    </pre>
                  </details>
                  <div className="mt-4 grid gap-2 sm:grid-cols-3">
                    {['productName', 'brand', 'category'].map((field) => (
                      <label key={field} className="text-xs text-ink-soft">
                        {field}
                        <input
                          value={correction[field] ?? product[field] ?? ''}
                          onChange={(event) => updateCorrection(product._id, field, event.target.value, product)}
                          className="mt-1 w-full rounded-lg border border-line bg-cream px-3 py-2 text-sm text-ink"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="text-xs text-ink-soft">
                      Image view
                      <select
                        value={imageView[product._id] || 'front'}
                        onChange={(event) => setImageView((current) => ({ ...current, [product._id]: event.target.value }))}
                        className="ml-2 rounded-lg border border-line bg-cream px-2 py-2 text-sm text-ink"
                      >
                        {['front', 'back', 'ingredients', 'nutrition', 'barcode'].map((view) => (
                          <option key={view} value={view}>{view}</option>
                        ))}
                      </select>
                    </label>
                    <label className="cursor-pointer rounded-full border border-line px-4 py-2 text-sm font-semibold">
                      Upload missing image
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          event.target.value = ''
                          uploadMissingImage(product._id, imageView[product._id] || 'front', file)
                        }}
                      />
                    </label>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => saveCorrection(submission)}
                      className="rounded-full border border-line px-4 py-2 text-sm font-semibold disabled:opacity-60"
                    >
                      Save corrections
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => reviewSubmission(submission, 'approved')}
                      className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      Approve review
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => reviewSubmission(submission, 'rejected')}
                      className="rounded-full border border-fail px-4 py-2 text-sm font-semibold text-fail disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-ink-soft">
                    Administrator review is not an FSSAI licence check or government product certification.
                  </p>
                </article>
              )
            })}
          </div>
        )}
      </section>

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
