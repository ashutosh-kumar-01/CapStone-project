import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FileDown, QrCode, MessageSquareText } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import LabelPreview from '../components/LabelPreview'
import { findingsFor, productById, ruleById, SCANS } from '../data/mock'
import { apiRequest } from '../lib/api'

export default function ScanResult() {
  const { scanId } = useParams()
  if (/^[a-f\d]{24}$/i.test(scanId)) return <LiveScanResult scanId={scanId} />
  return <DemoScanResult scanId={scanId} />
}

function DemoScanResult({ scanId }) {
  const scan = SCANS.find((s) => s.id === scanId) || SCANS[0]
  const product = productById(scan.productId)
  const findings = findingsFor(product.id)
  const [active, setActive] = useState(findings[0])
  const [tab, setTab] = useState('findings')
  const rule = useMemo(() => (active ? ruleById(active.ruleId) : null), [active])

  return (
    <div>
      <PageHeader
        kicker={scan.id}
        title={product.name}
        subtitle={`${product.brand} · ${product.packSize} · OCR confidence ${(scan.ocrConfidence * 100).toFixed(0)}%. Decision-support result — not a legal certification.`}
        action={
          <div className="flex gap-2">
            <Link to="/app/assistant" className="rounded-full border border-line px-4 py-2 text-sm">
              <span className="inline-flex items-center gap-2">
                <MessageSquareText size={14} /> Ask why
              </span>
            </Link>
            <Link
              to={`/p/${product.passportId}`}
              className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm text-cream"
            >
              <QrCode size={14} /> Passport
            </Link>
          </div>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2">
        <StatusBadge status={product.status} />
        <span className="rounded-full border border-line px-3 py-1 text-xs">Food-fit {product.foodFit}/100</span>
        <span className="rounded-full border border-line px-3 py-1 text-xs">{scan.summary}</span>
      </div>

      <div className="mb-6 flex gap-2 border-b border-line">
        {['findings', 'nutrition', 'fields'].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize ${tab === t ? 'border-b-2 border-forest font-semibold' : 'text-ink-soft'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'findings' && (
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <LabelPreview productId={product.id} view={active?.evidence.view} highlight={active?.evidence} />
          <div className="space-y-3">
            {findings.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActive(f)}
                className={`w-full rounded-2xl border p-4 text-left ${
                  active?.id === f.id ? 'border-forest bg-cream' : 'border-line bg-cream/50'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{f.field}</p>
                  <StatusBadge status={f.status} />
                </div>
                <p className="mt-1 text-sm text-ink-soft">{f.value}</p>
                <p className="mt-2 text-sm">{f.reason}</p>
                {active?.id === f.id && rule && (
                  <div className="mt-3 rounded-xl bg-paper p-3 text-xs">
                    <p className="font-semibold text-forest">{rule.id} · {rule.version}</p>
                    <p className="mt-1">{rule.source}</p>
                    {f.evidence.ocr && (
                      <p className="mt-2 font-mono text-[11px] text-ink-soft">OCR: “{f.evidence.ocr}”</p>
                    )}
                    <p className="mt-1 text-ink-soft">Confidence {(f.confidence * 100).toFixed(0)}%</p>
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'nutrition' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-line bg-cream p-6">
            <h2 className="font-display text-2xl">Declared nutrition</h2>
            <p className="text-sm text-ink-soft">{product.nutrition.basis}</p>
            <table className="mt-4 w-full text-sm">
              <tbody>
                {[
                  ['Energy', `${product.nutrition.energy} kcal`],
                  ['Protein', `${product.nutrition.protein} g`],
                  ['Carbohydrate', `${product.nutrition.carbs} g`],
                  ['Total sugars', `${product.nutrition.sugar} g`],
                  ['Fat', `${product.nutrition.fat} g`],
                  ['Saturated fat', `${product.nutrition.satFat} g`],
                  ['Fibre', `${product.nutrition.fibre} g`],
                  ['Sodium', `${product.nutrition.sodium} mg`],
                ].map(([k, v]) => (
                  <tr key={k} className="border-b border-line">
                    <td className="py-2">{k}</td>
                    <td className="py-2 text-right font-semibold">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-3xl border border-line bg-ink p-6 text-cream">
            <h2 className="font-display text-2xl text-gold">Ingredients</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {product.ingredients.map((i) => (
                <li key={i} className="border-b border-white/10 pb-2">
                  {i}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-cream/50">
              Allergens declared: {product.allergens.length ? product.allergens.join(', ') : 'none extracted'}. Allergy
              output is conservative and based only on declared ingredients.
            </p>
            <Link to="/app/preferences" className="mt-6 inline-block text-sm text-gold">
              Recalculate food-fit against my profile →
            </Link>
          </div>
        </div>
      )}

      {tab === 'fields' && (
        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            ['Manufacturer', product.manufacturer],
            ['MRP', product.mrp],
            ['Net quantity', product.packSize],
            ['Mfg date', product.mfg],
            ['Expiry / best before', product.expiry],
            ['FSSAI licence', product.fssai],
            ['Customer care', product.customerCare],
            ['Country of origin', product.country],
            ['Barcode', product.barcode],
            ['Passport', product.passportId],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-cream p-4">
              <dt className="text-[11px] uppercase tracking-[0.16em] text-ink-soft">{k}</dt>
              <dd className="mt-1 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <button
        type="button"
        onClick={() => window.print()}
        className="mt-8 inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm"
      >
        <FileDown size={14} /> Print / save PDF report
      </button>
    </div>
  )
}

function LiveScanResult({ scanId }) {
  const [scan, setScan] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest(`/api/scans/${scanId}`)
      .then((result) => {
        if (active) setScan(result)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => {
      active = false
    }
  }, [scanId])

  if (error) return <p role="alert" className="rounded-xl bg-fail/10 p-4 text-sm text-fail">{error}</p>
  if (!scan) return <p className="text-sm text-ink-soft">Loading extracted scan…</p>

  const product = scan.productId
  const extraction = scan.extractedProduct || {}
  const fields = [
    ['Product name', 'productName'],
    ['Brand', 'brand'],
    ['Category', 'category'],
    ['Net quantity', 'netQuantity'],
    ['MRP', 'mrp'],
    ['Batch / lot', 'batchOrLotNumber'],
    ['Manufacture date', 'manufactureDate'],
    ['Best before / use by', 'bestBeforeOrUseBy'],
    ['Manufacturer / packer', 'manufacturerOrPacker'],
    ['Manufacturer address', 'manufacturerAddress'],
    ['FSSAI licence text', 'fssaiLicenseNumber'],
    ['Customer care', 'customerCare'],
    ['Country of origin', 'countryOfOrigin'],
    ['Allergen declaration', 'allergenDeclaration'],
    ['Vegetarian / non-vegetarian mark', 'vegetarianOrNonVegetarianMark'],
    ['Ingredients', 'ingredients'],
  ]

  function displayValue(value) {
    if (value === null || value === undefined || value === '') return 'Not readable in supplied images'
    if (Array.isArray(value)) return value.length ? value.join(', ') : 'None extracted'
    return String(value)
  }

  return (
    <div>
      <PageHeader
        kicker={`Live scan · ${scan._id.slice(-8)}`}
        title={product?.name || 'Pack label extraction'}
        subtitle="Values below were extracted from the uploaded images and OCR text. Check the original package and correct uncertain fields before using them."
        action={
          <Link to="/app/scan" className="rounded-full bg-ink px-4 py-2 text-sm text-cream">
            Scan another package
          </Link>
        }
      />
      <div role="note" className="mb-6 rounded-2xl border border-review bg-review/10 p-4 text-sm">
        Extraction is not verification. No Legal Metrology or FSSAI compliance decision was made. Barcode catalog results,
        when present, are third-party data and may be incomplete.
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        <span className="rounded-full border border-line px-3 py-1 text-xs">
          {scan.ocrAvailable === false
            ? 'OCR unavailable · Gemini image extraction used'
            : `OCR confidence ${(Number(scan.ocrConfidence || 0) * 100).toFixed(0)}%`}
        </span>
        <span className="rounded-full border border-line px-3 py-1 text-xs">Compliance: Not assessed</span>
        {scan.decodedBarcode && (
          <span className="rounded-full border border-line px-3 py-1 text-xs">
            {scan.decodedBarcode.format}: {scan.decodedBarcode.value}
          </span>
        )}
      </div>

      <section className="rounded-3xl border border-line bg-cream p-5 sm:p-6">
        <h2 className="font-display text-2xl">Extracted product fields</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {fields.map(([label, key]) => {
            const field = extraction[key]
            return (
              <div key={key} className="rounded-xl bg-paper p-3">
                <dt className="text-[10px] uppercase tracking-[0.16em] text-ink-soft">{label}</dt>
                <dd className="mt-1 break-words text-sm font-medium">{displayValue(field?.value)}</dd>
                {field?.exactText && <dd className="mt-1 text-xs text-ink-soft">Seen as: “{field.exactText}”</dd>}
                {Number.isFinite(field?.confidence) && (
                  <dd className="mt-1 text-[11px] text-ink-soft">Model confidence estimate: {(field.confidence * 100).toFixed(0)}%</dd>
                )}
              </div>
            )
          })}
        </dl>
      </section>

      <section className="mt-6 rounded-3xl border border-line bg-cream p-5 sm:p-6">
        <h2 className="font-display text-2xl">Nutrition as read</h2>
        <p className="text-sm text-ink-soft">Declared basis: {extraction.nutrition?.declaredBasis || 'Not readable'}</p>
        {extraction.nutrition?.values?.length ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {extraction.nutrition.values.map((item, index) => (
              <li key={`${item.nutrient}-${index}`} className="rounded-xl bg-paper p-3 text-sm">
                <strong>{item.nutrient}:</strong> {item.amount || 'Unreadable'} {item.unit || ''}
                {item.exactText && <span className="block text-xs text-ink-soft">“{item.exactText}”</span>}
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-ink-soft">No nutrition values were extracted from these images.</p>}
      </section>

      {scan.barcodeLookup && (
        <section className="mt-6 rounded-3xl border border-line bg-cream p-5 sm:p-6">
          <h2 className="font-display text-2xl">Barcode catalog match</h2>
          {scan.barcodeLookup.found ? (
            <>
              <p className="mt-2 font-semibold">{scan.barcodeLookup.name || 'Catalog product'}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {scan.barcodeLookup.brands || 'Brand not listed'} · {scan.barcodeLookup.quantity || 'Quantity not listed'}
              </p>
              {scan.barcodeLookup.categories && <p className="mt-2 text-sm"><strong>Categories:</strong> {scan.barcodeLookup.categories}</p>}
              {scan.barcodeLookup.ingredients && <p className="mt-2 text-sm"><strong>Ingredients:</strong> {scan.barcodeLookup.ingredients}</p>}
              {scan.barcodeLookup.allergens && <p className="mt-2 text-sm"><strong>Allergens:</strong> {scan.barcodeLookup.allergens}</p>}
              <p className="mt-2 text-xs text-ink-soft">{scan.barcodeLookup.notice}</p>
            </>
          ) : <p className="mt-2 text-sm text-ink-soft">{scan.barcodeLookup.reason || 'No catalog match.'}</p>}
          <p className="mt-2 text-xs text-ink-soft">Source: {scan.barcodeLookup.source || 'Barcode decoder'}</p>
        </section>
      )}

      {!!scan.processingWarnings?.length && (
        <section className="mt-6 rounded-3xl border border-line bg-cream p-5">
          <h2 className="font-semibold">Scan notes</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
            {scan.processingWarnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        </section>
      )}

      <section className="mt-6 rounded-3xl border border-line bg-cream p-5 sm:p-6">
        <h2 className="font-display text-2xl">OCR text by image</h2>
        <div className="mt-3 space-y-3">
          {scan.images.map((image, index) => (
            <article key={`${image.originalName}-${index}`} className="rounded-xl bg-paper p-3">
              <p className="text-xs font-semibold">{image.view} · {image.originalName}</p>
              <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-ink-soft">{image.ocr?.text || 'No text detected.'}</pre>
            </article>
          ))}
        </div>
      </section>

      <button
        type="button"
        onClick={() => window.print()}
        className="mt-6 rounded-full border border-line px-4 py-2 text-sm"
      >
        <FileDown size={14} className="mr-2 inline" />Print / save extraction
      </button>
    </div>
  )
}
