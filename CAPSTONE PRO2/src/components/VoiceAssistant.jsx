import { useEffect, useRef, useState } from 'react'
import { Bot, Mic, MicOff, Send, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { Link } from 'react-router-dom'

function answerQuestion(question) {
  const query = question.toLowerCase()

  if (query.includes('peakfuel') || query.includes('mrp') || query.includes('flag')) {
    return 'In the demo, the PeakFuel bar is flagged because its MRP appears as “Rs 99”. The check expects the rupee symbol and tax-inclusive wording. This is a label review result, not a legal determination.'
  }
  if (query.includes('scan') || query.includes('how do')) {
    return 'To check a product, open the scan desk and add clear photos of the front, back, side, and nutrition panels. The demo extracts label details and compares them with its configured checks.'
  }
  if (query.includes('food') || query.includes('nutrition') || query.includes('fit')) {
    return 'Food-fit scores compare declared nutrition and ingredients with selected preferences. They are preference guidance only, not medical advice or a dietary recommendation.'
  }
  if (query.includes('passport') || query.includes('qr')) {
    return 'A Product Trust Passport is a QR-accessible page showing the product details, scan findings, and evidence available in the demo.'
  }
  return 'I can explain the sample scan, label checks, food-fit scores, and Product Trust Passport. Try asking “Why was the PeakFuel bar flagged?” Answers use demo information and are not legal or medical advice.'
}

export default function VoiceAssistant({ authenticated = false }) {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState(
    'Hi! Ask me about a sample scan, label checks, food-fit scores, or Product Trust Passports.',
  )
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [notice, setNotice] = useState('')
  const recognitionRef = useRef(null)

  const canSpeak = typeof window !== 'undefined' && Boolean(window.speechSynthesis)

  useEffect(
    () => () => {
      recognitionRef.current?.stop()
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel()
      }
    },
    [],
  )

  function submitQuestion(event) {
    event.preventDefault()
    const trimmedQuestion = question.trim()
    if (!trimmedQuestion) return
    setAnswer(answerQuestion(trimmedQuestion))
    setQuestion('')
    setNotice('')
  }

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setNotice('Voice input is not supported in this browser. You can still type a question.')
      return
    }

    const recognition = new SpeechRecognition()
    recognition.lang = 'en-IN'
    recognition.continuous = false
    recognition.interimResults = false
    recognition.onstart = () => {
      setListening(true)
      setNotice('Listening…')
    }
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript
      setQuestion(transcript)
      setAnswer(answerQuestion(transcript))
      setNotice('')
    }
    recognition.onerror = (event) => {
      setNotice(
        event.error === 'not-allowed'
          ? 'Microphone access was denied. Allow microphone access or type a question.'
          : `Voice input could not start (${event.error}). You can type a question instead.`,
      )
    }
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition

    try {
      recognition.start()
    } catch {
      setListening(false)
      setNotice('Voice input could not start. You can type a question instead.')
    }
  }

  function stopListening() {
    recognitionRef.current?.stop()
    setListening(false)
    setNotice('')
  }

  function readAnswer() {
    if (!canSpeak) {
      setNotice('Read-aloud is not supported in this browser.')
      return
    }

    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(answer)
    utterance.lang = 'en-IN'
    utterance.onstart = () => setSpeaking(true)
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => {
      setSpeaking(false)
      setNotice('Read-aloud could not be played. You can read the answer above.')
    }
    window.speechSynthesis.speak(utterance)
    setNotice('')
  }

  function stopSpeaking() {
    window.speechSynthesis.cancel()
    setSpeaking(false)
  }

  return (
    <section id="voice-assistant" className="relative z-10 scroll-mt-6 border-y border-white/10 bg-forest/35">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-6 py-16 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-gold">
            <Sparkles size={14} /> Voice agent
          </p>
          <h2 className="mt-3 font-display text-4xl">Ask about a label, out loud.</h2>
          <p className="mt-4 max-w-lg text-cream/65">
            Try the voice assistant here. Ask about a sample finding, or type instead if
            microphone access is unavailable.
          </p>
          <Link
            to={authenticated ? '/app/scan' : '/register'}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gold px-5 py-3 text-sm font-semibold text-ink"
          >
            {authenticated ? 'Start a scan' : 'Open the scan desk'}
          </Link>
        </div>

        <div className="rounded-3xl border border-white/10 bg-ink/70 p-5 shadow-xl sm:p-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-full bg-gold/15 text-gold">
              <Bot size={21} aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-semibold">PackPramaan voice assistant</h3>
              <p className="text-xs text-cream/50">Demo answers · English (India)</p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl bg-paper p-4 text-sm leading-6 text-ink" aria-live="polite">
            {answer}
          </div>

          <form onSubmit={submitQuestion} className="mt-4 flex gap-2">
            <label className="sr-only" htmlFor="voice-assistant-question">Ask the assistant</label>
            <input
              id="voice-assistant-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask about a sample label…"
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-cream outline-none placeholder:text-cream/40 focus:border-gold"
            />
            <button
              type="submit"
              aria-label="Send question"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-gold text-ink hover:bg-gold/90"
            >
              <Send size={16} aria-hidden="true" />
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={listening ? stopListening : startListening}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-medium hover:border-gold disabled:cursor-not-allowed disabled:opacity-50"
              aria-pressed={listening}
            >
              {listening ? <MicOff size={15} /> : <Mic size={15} />}
              {listening ? 'Stop listening' : 'Ask by voice'}
            </button>
            <button
              type="button"
              onClick={speaking ? stopSpeaking : readAnswer}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-medium hover:border-gold"
              aria-pressed={speaking}
            >
              {speaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {speaking ? 'Stop read-aloud' : 'Read answer aloud'}
            </button>
          </div>

          {notice && <p className="mt-3 text-xs text-gold" role="status">{notice}</p>}
          <p className="mt-4 text-[11px] leading-5 text-cream/40">
            Uses your browser’s speech features. Responses are based on sample data, not a live AI service, and
            are not legal or medical advice.
          </p>
        </div>
      </div>
    </section>
  )
}
