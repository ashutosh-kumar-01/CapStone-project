import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import QrMark from '../components/QrMark'
import useDemoCatalog from '../hooks/useDemoCatalog'
import { toDemoProduct } from '../lib/demoData'

export default function Passport() {
  const { catalog, loading, error } = useDemoCatalog()
  const products = catalog.products.map(toDemoProduct)

  return (
    <div>
      <PageHeader
        kicker="MongoDB demo records"
        title="Sample Product Passports"
        subtitle="Passport records are read from MongoDB. These classroom examples are synthetic and do not verify real packaged goods."
      />
      <div role="note" className="mb-5 rounded-2xl border border-review bg-review/10 p-4 text-sm">
        Sample data only. The QR graphic is illustrative, and no product inspection or compliance assessment has been performed.
      </div>
      {error && <p role="alert" className="mb-4 rounded-xl bg-fail/10 p-4 text-sm text-fail">{error}</p>}
      {loading && <p className="mb-4 text-sm text-ink-soft">Loading passports…</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {products.map((product) => (
          <article key={product.id} className="rounded-3xl border border-line bg-cream p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-gold">{product.passportId}</p>
                <h2 className="mt-1 font-display text-2xl">{product.name}</h2>
                <p className="text-sm text-ink-soft">{product.brand} · {product.packSize}</p>
              </div>
              <span className="rounded-full border border-review px-2.5 py-0.5 text-[10px] font-semibold uppercase text-review">Demo</span>
            </div>
            <div className="mt-4 flex justify-center"><QrMark /></div>
            <p className="mt-3 text-center text-xs text-ink-soft">Illustrative QR graphic — not machine-readable</p>
            <Link
              to={`/p/${product.passportId}`}
              className="mt-4 block rounded-full bg-ink py-2 text-center text-sm font-semibold text-cream"
            >
              Open sample passport
            </Link>
          </article>
        ))}
      </div>
      {!loading && products.length === 0 && !error && (
        <p className="text-sm text-ink-soft">No demo passports yet. Run `npm run seed:demo` in the backend folder.</p>
      )}
    </div>
  )
}
