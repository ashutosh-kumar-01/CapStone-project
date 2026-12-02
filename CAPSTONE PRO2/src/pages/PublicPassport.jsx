import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Logo from '../components/Logo'
import QrMark from '../components/QrMark'
import LabelPreview from '../components/LabelPreview'
import { apiRequest } from '../lib/api'
import { toDemoProduct } from '../lib/demoData'

export default function PublicPassport() {
  const { code } = useParams()
  const [passport, setPassport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest(`/api/p/${encodeURIComponent(code)}`)
      .then((result) => {
        if (active) setPassport(result)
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
  }, [code])

  const product = passport?.productId ? toDemoProduct(passport.productId) : null

  return (
    <div className="min-h-screen bg-paper paper-grid">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-6">
        <Logo />
        <Link to="/login" className="text-sm text-forest">Open desk</Link>
      </header>
      {loading ? (
        <p className="mx-auto max-w-3xl px-6 py-12 text-sm text-ink-soft">Loading passport…</p>
      ) : error || !product ? (
        <div className="grid min-h-[50vh] place-items-center px-6">
          <p role="alert" className="text-center text-ink-soft">{error || 'Unknown passport.'}</p>
        </div>
      ) : (
        <article className="mx-auto mb-16 max-w-3xl rounded-3xl border border-line bg-cream p-6 sm:p-10">
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">Sample Digital Product Passport</p>
          <div role="note" className="mt-4 rounded-2xl border border-review bg-review/10 p-4 text-sm">
            Synthetic classroom sample only. This record is not verified product information; no images were scanned,
            no OCR was run, and no legal compliance assessment was made.
          </div>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-4xl">{product.name}</h1>
              <p className="mt-1 text-ink-soft">{product.brand} · {product.packSize}</p>
            </div>
            <span className="rounded-full border border-review px-3 py-1 text-xs font-semibold uppercase text-review">Demo</span>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-[1fr_auto]">
            <LabelPreview productId={product.id} />
            <div className="flex flex-col items-center rounded-2xl border border-line bg-paper p-4">
              <QrMark size={132} />
              <p className="mt-2 font-mono text-xs">{product.passportId}</p>
              <p className="mt-2 max-w-36 text-center text-[10px] text-ink-soft">Illustrative QR graphic; not scannable</p>
            </div>
          </div>
          <dl className="mt-8 grid gap-3 sm:grid-cols-2">
            {[
              ['Sample price', product.mrp],
              ['Sample manufacturer', product.manufacturer],
              ['Licence field', product.fssai],
              ['Date fields', `${product.mfg} / ${product.expiry}`],
              ['Ingredients', product.ingredients.join(', ') || 'Not supplied'],
              ['Allergens', product.allergens.join(', ') || 'None listed in sample'],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-paper p-3">
                <dt className="text-[10px] uppercase tracking-[0.16em] text-ink-soft">{label}</dt>
                <dd className="text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 text-xs leading-5 text-ink-soft">
            Retrieved from the PackPramaan backend. The fields above are synthetic seed data for demonstration only.
          </p>
        </article>
      )}
    </div>
  )
}
