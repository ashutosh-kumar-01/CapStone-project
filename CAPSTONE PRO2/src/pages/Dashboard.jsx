import { Link } from 'react-router-dom'
import { ArrowUpRight, ScanLine } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../context/AuthContext'
import { formatDate } from '../lib/utils'
import { toDemoProduct, toDemoScan } from '../lib/demoData'
import useDemoCatalog from '../hooks/useDemoCatalog'
import VoiceAssistant from '../components/VoiceAssistant'

export default function Dashboard() {
  const { user } = useAuth()
  const { catalog, loading, error } = useDemoCatalog()
  const products = catalog.products.map(toDemoProduct)
  const scans = catalog.scans.map(toDemoScan)
  const recent = scans.slice(0, 5)

  return (
    <div>
      <PageHeader
        kicker={`${user.role} desk`}
        title={`Namaste, ${user.name.split(' ')[0]}.`}
        subtitle="Classroom demo catalog loaded from the Express API and MongoDB. These synthetic records are not real OCR scans or compliance assessments."
        action={
          <Link
            to="/app/scan"
            className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-cream"
          >
            <ScanLine size={16} /> New scan
          </Link>
        }
      />

      <div role="note" className="mb-6 rounded-2xl border border-review bg-review/10 p-4 text-sm">
        <strong>DEMO DATA:</strong> Product and nutrition values are synthetic examples. No OCR was run and no legal
        compliance decisions were made.
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl bg-fail/10 p-4 text-sm text-fail">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Demo products', value: loading ? '…' : products.length },
          { label: 'Sample scan records', value: loading ? '…' : scans.length },
          { label: 'OCR runs performed', value: '0' },
          { label: 'Compliance assessments', value: '0' },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-line bg-cream p-5">
            <p className="text-[11px] uppercase tracking-[0.18em] text-ink-soft">{item.label}</p>
            <p className="mt-2 font-display text-3xl">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-3xl border border-line bg-cream p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl">Sample records</h2>
            <Link to="/app/history" className="text-sm text-forest">View all</Link>
          </div>
          {loading && <p className="text-sm text-ink-soft">Loading demo catalog…</p>}
          {!loading && !error && recent.length === 0 && (
            <p className="text-sm text-ink-soft">No demo catalog yet. Run `npm run seed:demo` in the backend folder.</p>
          )}
          <ul className="space-y-3">
            {recent.map((scan, index) => (
              <li key={scan.id}>
                <Link
                  to={`/p/${scan.product?.passportId}`}
                  className="flex items-center gap-4 rounded-2xl border border-line p-3 hover:border-forest"
                >
                  <div className="grid h-16 w-14 shrink-0 place-items-center rounded-lg bg-forest text-xs font-semibold text-cream">
                    DEMO {String(index + 1).padStart(2, '0')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{scan.product?.name || 'Sample product'}</p>
                    <p className="text-xs text-ink-soft">
                      {formatDate(scan.createdAt)} · Synthetic record only
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-review">Sample</span>
                  <ArrowUpRight size={16} className="text-ink-soft" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-line bg-ink p-6 text-cream">
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold">MongoDB catalog</p>
          <h2 className="mt-1 font-display text-2xl">Demo products</h2>
          {loading && <p className="mt-5 text-sm text-cream/60">Loading…</p>}
          <ul className="mt-5 space-y-4">
            {products.slice(0, 6).map((product) => (
              <li key={product.id} className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <p className="font-medium">{product.name}</p>
                  <p className="text-xs text-cream/50">{product.passportId}</p>
                </div>
                <Link to={`/p/${product.passportId}`} className="text-sm text-gold">Open</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-8 -mx-4 sm:-mx-8">
        <VoiceAssistant authenticated />
      </div>
    </div>
  )
}
