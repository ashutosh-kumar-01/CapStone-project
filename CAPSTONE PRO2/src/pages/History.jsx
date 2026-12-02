import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import { formatDate } from '../lib/utils'
import { toDemoScan } from '../lib/demoData'
import useDemoCatalog from '../hooks/useDemoCatalog'

export default function History() {
  const { catalog, loading, error } = useDemoCatalog()
  const scans = catalog.scans.map(toDemoScan)

  return (
    <div>
      <PageHeader
        kicker="MongoDB demo ledger"
        title="Sample history"
        subtitle="These records are served by the backend from MongoDB. They are synthetic examples, not completed inspections."
      />
      <div role="note" className="mb-5 rounded-2xl border border-review bg-review/10 p-4 text-sm">
        Sample data only: no label images, OCR, or compliance evaluation are attached to these rows.
      </div>
      {error && <p role="alert" className="mb-4 rounded-xl bg-fail/10 p-4 text-sm text-fail">{error}</p>}
      <div className="overflow-x-auto rounded-3xl border border-line bg-cream">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-paper text-left text-[11px] uppercase tracking-[0.16em] text-ink-soft">
            <tr>
              <th className="px-4 py-3">Sample record</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Record type</th>
              <th className="px-4 py-3">Images</th>
              <th className="px-4 py-3">Assessment</th>
            </tr>
          </thead>
          <tbody>
            {scans.map((scan) => (
              <tr key={scan.id} className="border-t border-line">
                <td className="px-4 py-3 font-mono text-xs">{scan.id.slice(-8)}</td>
                <td className="px-4 py-3">
                  <Link className="font-semibold text-forest" to={`/p/${scan.product?.passportId}`}>
                    {scan.product?.name || 'Sample product'}
                  </Link>
                </td>
                <td className="px-4 py-3 text-ink-soft">{formatDate(scan.createdAt)}</td>
                <td className="px-4 py-3">Synthetic demo</td>
                <td className="px-4 py-3">{scan.images.length}</td>
                <td className="px-4 py-3 text-ink-soft">Not performed</td>
              </tr>
            ))}
            {!loading && scans.length === 0 && !error && (
              <tr><td className="px-4 py-8 text-center text-ink-soft" colSpan="6">Run `npm run seed:demo` in `backend` to create classroom examples.</td></tr>
            )}
            {loading && <tr><td className="px-4 py-8 text-center text-ink-soft" colSpan="6">Loading sample history…</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
