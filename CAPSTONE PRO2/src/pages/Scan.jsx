import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Barcode, Camera, ImagePlus, Trash2, Video, VideoOff } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { apiRequest } from '../lib/api'

const SLOTS = [
  { id: 'front', label: 'Front / product name' },
  { id: 'back', label: 'Back panel / ingredients' },
  { id: 'nutrition', label: 'Nutrition table' },
  { id: 'side', label: 'Date, price, barcode / extra' },
]

export default function Scan() {
  const navigate = useNavigate()
  const [files, setFiles] = useState({})
  const filesRef = useRef(files)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [barcode, setBarcode] = useState('')
  const [lookup, setLookup] = useState(null)
  const [lookingUp, setLookingUp] = useState(false)
  const [cameraScanning, setCameraScanning] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const videoRef = useRef(null)
  const scannerControlsRef = useRef(null)

  useEffect(() => {
    filesRef.current = files
  }, [files])

  useEffect(() => () => {
    Object.values(filesRef.current).forEach((file) => URL.revokeObjectURL(file.url))
    scannerControlsRef.current?.stop()
  }, [])

  function onFile(slot, file) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Each image must be 8 MB or smaller.')
      return
    }
    setError('')
    if (files[slot]) URL.revokeObjectURL(files[slot].url)
    const nextFile = { name: file.name, file, url: URL.createObjectURL(file) }
    setFiles((current) => ({ ...current, [slot]: nextFile }))
  }

  function removeFile(slot) {
    if (files[slot]) URL.revokeObjectURL(files[slot].url)
    setFiles((current) => {
      const next = { ...current }
      delete next[slot]
      return next
    })
  }

  async function runScan() {
    const selected = SLOTS.filter((slot) => files[slot.id])
    if (selected.length === 0) {
      setError('Add at least one clear package image.')
      return
    }

    setRunning(true)
    setError('')
    const form = new FormData()
    selected.forEach((slot, index) => {
      form.append('images', files[slot.id].file, files[slot.id].name)
      form.append(`view${index}`, slot.id)
    })

    try {
      const result = await apiRequest('/api/scans/process', { method: 'POST', body: form })
      navigate(`/app/scans/${result.scanId}`)
    } catch (requestError) {
      setError(requestError.message)
      setRunning(false)
    }
  }

  async function searchBarcode(code) {
    if (!/^\d{8,14}$/.test(code)) {
      setError('Enter an 8–14 digit UPC/EAN product barcode.')
      return
    }
    setLookingUp(true)
    setError('')
    setLookup(null)
    try {
      const result = await apiRequest(`/api/products/barcode/${encodeURIComponent(code)}`)
      setLookup(result)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLookingUp(false)
    }
  }

  async function lookupBarcode(event) {
    event.preventDefault()
    await searchBarcode(barcode.trim())
  }

  async function startCameraScanner() {
    setCameraError('')
    setError('')
    setCameraScanning(true)
    try {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      if (!videoRef.current) throw new Error('Camera preview could not be initialized.')
      const { BrowserMultiFormatReader } = await import('@zxing/browser')
      const reader = new BrowserMultiFormatReader()
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result, _decodeError, controls) => {
          if (!result) return
          controls.stop()
          scannerControlsRef.current = null
          setCameraScanning(false)
          const value = result.getText().trim()
          setBarcode(value)
          searchBarcode(value)
        },
      )
      if (!videoRef.current) controls.stop()
      else scannerControlsRef.current = controls
    } catch (scanError) {
      setCameraScanning(false)
      setCameraError(scanError.message || 'Camera access is unavailable.')
    }
  }

  function stopCameraScanner() {
    scannerControlsRef.current?.stop()
    scannerControlsRef.current = null
    setCameraScanning(false)
  }

  const filled = Object.keys(files).length

  return (
    <div>
      <PageHeader
        kicker="Live image processing"
        title="Scan a real package"
        subtitle="Upload package photos. The backend sends them to OCR and Gemini extraction, then stores the extracted record. No compliance verdict is produced."
      />

      <div role="note" className="mb-6 rounded-2xl border border-review bg-review/10 p-4 text-sm">
        Use upright, sharp, glare-free photos with the complete panel visible. Gemini and OCR can misread packaging;
        review extracted values before relying on them. Uploaded photos are sent to the configured backend, OCR service,
        and Gemini, and are stored locally by the backend. Compliance is not assessed.
      </div>

      <section className="mb-8 rounded-3xl border border-line bg-cream p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Barcode className="mt-1 text-gold" />
          <div className="flex-1">
            <h2 className="font-display text-xl">Look up a UPC / EAN barcode</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Uses the public Open Food Facts catalog when a matching record exists. Catalog details may be incomplete
              or community supplied; they are not official verification.
            </p>
            <form onSubmit={lookupBarcode} className="mt-4 flex flex-wrap gap-2">
              <input
                inputMode="numeric"
                autoComplete="off"
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                placeholder="Enter 8–14 barcode digits"
                aria-label="Product barcode"
                className="min-w-[220px] flex-1 rounded-xl border border-line bg-paper px-3 py-2.5"
              />
              <button
                type="submit"
                disabled={lookingUp}
                className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-cream disabled:opacity-60"
              >
                {lookingUp ? 'Searching…' : 'Look up'}
              </button>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              {!cameraScanning ? (
                <button
                  type="button"
                  onClick={startCameraScanner}
                  className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-semibold"
                >
                  <Video size={15} /> Scan with camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCameraScanner}
                  className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-semibold"
                >
                  <VideoOff size={15} /> Stop camera
                </button>
              )}
            </div>
            {cameraScanning && (
              <video
                ref={videoRef}
                muted
                autoPlay
                playsInline
                aria-label="Live barcode camera preview"
                className="mt-3 max-h-72 w-full rounded-xl bg-ink object-contain"
              />
            )}
            {cameraError && <p role="alert" className="mt-3 text-sm text-fail">{cameraError}</p>}
            {lookup && (
              <div className="mt-4 rounded-xl border border-line bg-paper p-4 text-sm">
                {lookup.found ? (
                  <>
                    <p className="font-semibold">{lookup.name || 'Name not listed'}</p>
                    <p className="mt-1 text-ink-soft">{lookup.brands || 'Brand not listed'} · {lookup.quantity || 'Quantity not listed'}</p>
                    {lookup.categories && <p className="mt-2"><strong>Catalog categories:</strong> {lookup.categories}</p>}
                    {lookup.ingredients && <p className="mt-2"><strong>Catalog ingredients:</strong> {lookup.ingredients}</p>}
                    {lookup.allergens && <p className="mt-2"><strong>Catalog allergens:</strong> {lookup.allergens}</p>}
                    <p className="mt-2 text-xs text-ink-soft">Compare catalog data with the physical label; it may be incomplete or outdated.</p>
                    <p className="mt-2 text-xs text-ink-soft">Source: {lookup.source}. {lookup.notice}</p>
                  </>
                ) : (
                  <p>{lookup.reason}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        {SLOTS.map((slot) => (
          <div key={slot.id} className="relative min-h-[220px] overflow-hidden rounded-3xl border border-dashed border-line bg-cream">
            {files[slot.id] ? (
              <>
                <img src={files[slot.id].url} alt={`${slot.label}: ${files[slot.id].name}`} className="absolute inset-0 h-full w-full object-contain" />
                <span className="absolute bottom-3 left-3 max-w-[75%] truncate rounded-full bg-ink/80 px-3 py-1 text-xs text-cream">
                  {slot.label} · {files[slot.id].name}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${slot.label} image`}
                  className="absolute right-3 top-3 rounded-full bg-ink p-2 text-cream"
                  onClick={() => removeFile(slot.id)}
                >
                  <Trash2 size={14} />
                </button>
              </>
            ) : (
              <label className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center">
                <ImagePlus className="text-gold" />
                <p className="mt-2 font-semibold">{slot.label}</p>
                <p className="text-xs text-ink-soft">JPEG, PNG, or WebP · up to 8 MB</p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="sr-only"
                  onChange={(event) => {
                    onFile(slot.id, event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
              </label>
            )}
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink-soft">{filled} / 4 package views attached.</p>
        <button
          type="button"
          onClick={runScan}
          disabled={running || filled === 0}
          className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 font-semibold text-cream disabled:opacity-60"
        >
          <Camera size={16} /> {running ? 'Processing real images…' : 'Run OCR and extract fields'}
        </button>
      </div>

      {running && (
        <p role="status" className="mt-5 rounded-2xl border border-line bg-cream p-4 text-sm">
          Uploading photos, reading visible text, checking for a barcode, and extracting label fields. This can take a
          minute. No compliance decision is made.
        </p>
      )}
      {error && <p role="alert" className="mt-5 rounded-xl bg-fail/10 p-4 text-sm text-fail">{error}</p>}
    </div>
  )
}
