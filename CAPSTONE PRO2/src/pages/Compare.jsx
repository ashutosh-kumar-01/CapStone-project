import { useState } from 'react'
import PageHeader from '../components/PageHeader'
import useDemoCatalog from '../hooks/useDemoCatalog'
import { toDemoProduct } from '../lib/demoData'

const ATTRS = [
  ['Protein (g/100g)', (product) => product.nutrition.protein],
  ['Sugar (g/100g)', (product) => product.nutrition.sugar],
  ['Fat (g/100g)', (product) => product.nutrition.fat],
  ['Energy (kcal/100g)', (product) => product.nutrition.energy],
  ['Listed price (synthetic)', (product) => product.mrp],
  ['Pack size (synthetic)', (product) => product.packSize],
  ['Assessment', () => 'Not performed'],
]

export default function Compare() {
  const { catalog, loading, error } = useDemoCatalog()
  const products = catalog.products.map(toDemoProduct)
  const [a, setA] = useState(null)
  const [b, setB] = useState(null)
  const pa = products.find((product) => product.id === a) || products[0]
  const pb = products.find((product) => product.id === b) || products[1]

  return (
    <div>
      <PageHeader
        kicker="Backend-connected demo"
        title="Compare two sample packs"
        subtitle="Synthetic examples loaded from the backend. Values are demonstration data, not real product nutrition or compliance results."
      />
      {error && <p role="alert" className="mb-4 rounded-xl bg-fail/10 p-4 text-sm text-fail">{error}</p>}
      <div role="note" className="mb-5 rounded-2xl border border-review bg-review/10 p-4 text-sm">
        All displayed product and nutrition values are synthetic. No compliance assessment has been performed.
      </div>
      {loading && <p className="text-sm text-ink-soft">Loading demo products…</p>}
      {!loading && products.length > 1 && (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-2">
            {[[a, setA], [b, setB]].map(([value, setValue], index) => (
              <select
                key={index}
                aria-label={`Sample product ${index + 1}`}
                className="rounded-xl border border-line bg-cream px-3 py-2"
                value={value || (index === 0 ? products[0].id : products[1].id)}
                onChange={(event) => setValue(event.target.value)}
              >
                {products.map((product) => (
                  <option key={product.id} value={product.id}>{product.name}</option>
                ))}
              </select>
            ))}
          </div>
          {pa && pb && (
            <div className="overflow-x-auto rounded-3xl border border-line bg-cream">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="bg-paper">
                    <th className="px-4 py-3 text-left">Attribute</th>
                    <th className="px-4 py-3 text-left">{pa.name}</th>
                    <th className="px-4 py-3 text-left">{pb.name}</th>
                  </tr>
                </thead>
                <tbody>
                  {ATTRS.map(([label, valueFor]) => (
                    <tr key={label} className="border-t border-line">
                      <td className="px-4 py-3 text-ink-soft">{label}</td>
                      <td className="px-4 py-3">{valueFor(pa) ?? 'Not supplied'}</td>
                      <td className="px-4 py-3">{valueFor(pb) ?? 'Not supplied'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {!loading && products.length === 0 && !error && (
        <p className="text-sm text-ink-soft">No demo data yet. Seed the 20 sample records from the backend.</p>
      )}
    </div>
  )
}
