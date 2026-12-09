import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { useWorkspace } from '../lib/store'
import { Link, navigate } from '../lib/router'
import { PIPELINE } from '../lib/api'
import { plural } from '../lib/format'
import '../styles/landing.css'

const Universe = lazy(() => import('./Universe'))

function canRender3D() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

// Words brighten as the reader scrolls through the passage.
function ScrollText({ children, as: Tag = 'p', className }) {
  const ref = useRef(null)
  const words = String(children).split(' ')
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.setProperty('--lit', words.length)
      return undefined
    }
    let raf = 0
    const update = () => {
      raf = 0
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight
      const progress = Math.min(Math.max((vh * 0.85 - rect.top) / (rect.height + vh * 0.35), 0), 1)
      el.style.setProperty('--lit', (progress * words.length * 1.15).toFixed(2))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [words.length])
  return (
    <Tag ref={ref} className={`scroll-text ${className || ''}`} aria-label={children}>
      {words.map((word, i) => (
        <span key={i} aria-hidden="true" style={{ '--i': i }}>{word} </span>
      ))}
    </Tag>
  )
}

const STEPS = [
  {
    title: 'Read',
    text: 'Each PDF or Word file is read one page or section at a time. Scanned pages go through OCR so their text counts too.',
  },
  {
    title: 'Divide',
    text: `The text is cut into passages of about ${PIPELINE.chunkSize} characters, overlapping by ${PIPELINE.chunkOverlap} so no sentence loses its neighbours.`,
  },
  {
    title: 'Fingerprint',
    text: `Every passage becomes a list of ${PIPELINE.dimensions} numbers that describes its meaning, stored in Postgres with pgvector.`,
  },
  {
    title: 'Match',
    text: `Your question gets the same treatment. Passages that score below ${PIPELINE.threshold} similarity are dropped before anything is written.`,
  },
  {
    title: 'Answer',
    text: 'The reply is written from the surviving passages alone, and each one is attached so you can read it yourself.',
  },
]

export default function Landing() {
  const { status, loaded, sources, documents, totals } = useWorkspace()
  const [hover, setHover] = useState(null)
  const [warp, setWarp] = useState(false)
  const [webgl] = useState(canRender3D)
  const story = useRef(null)
  const onHover = useCallback((value) => setHover(value), [])

  const enter = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !webgl) {
      navigate('/space')
      return
    }
    setWarp(true)
    setTimeout(() => navigate('/space'), 720)
  }

  useEffect(() => {
    document.title = 'Northstar: ask your documents'
  }, [])

  const online = status === 'online'
  const caption = !loaded
    ? status === 'waking'
      ? 'Waking the knowledge server. It sleeps when idle, so the first visit takes up to a minute.'
      : 'Looking for your workspace…'
    : !online
      ? 'The knowledge server isn’t reachable right now, so this sky has no names in it yet.'
      : documents.length === 0
        ? `${plural(sources.length, 'collection')}, waiting for their first document.`
        : `This sky is your workspace: ${plural(sources.length, 'collection')}, ${plural(totals.documents, 'document')}, ${plural(totals.chunks, 'passage')}. Each bright light is a document; the dust around it is its passages, one mote each.`

  return (
    <div className={`landing ${warp ? 'is-warping' : ''}`}>
      <a className="skip" href="#story">Skip to content</a>
      <header className="l-top">
        <Link to="/" className="brand" aria-label="Northstar home">
          <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path d="M16 2 L18.2 13.8 L30 16 L18.2 18.2 L16 30 L13.8 18.2 L2 16 L13.8 13.8 Z" fill="currentColor" /></svg>
          Northstar
        </Link>
        <Link to="/space" className="btn btn-ghost btn-sm">Open workspace</Link>
      </header>

      <section className="hero">
        {webgl && loaded && (
          <Suspense fallback={null}>
            <Universe sources={online ? sources : []} documents={online ? documents : []} onHover={onHover} warp={warp} />
          </Suspense>
        )}
        <div className="hero-veil" aria-hidden="true" />

        {hover && (
          <div className="star-card" role="status">
            <strong>{hover.name}</strong>
            <span>{hover.collection}</span>
            <span className="num">{hover.status === 'ready' ? plural(hover.chunks, 'passage') : `Status: ${hover.status}`}</span>
          </div>
        )}

        <div className="hero-copy">
          <h1 className="hero-title">
            <span className="line"><span>Your knowledge.</span></span>
            <span className="line"><span>Reimagined.</span></span>
          </h1>
          <p className="hero-sub">Ask questions of your own documents. Every answer arrives with the passages it was built from, so you can check it in a click.</p>
          <div className="hero-actions">
            <button className="btn btn-primary btn-lg" onClick={enter}>Enter your knowledge space</button>
            <button className="btn btn-ghost btn-lg" onClick={() => story.current?.scrollIntoView({ behavior: 'smooth' })}>Explore the experience</button>
          </div>
          <p className="hero-caption">{caption}</p>
        </div>
      </section>

      <main id="story" ref={story}>
        <section className="statement">
          <ScrollText as="h2">Ask anything. Understand everything. Then see exactly where the answer came from.</ScrollText>
        </section>

        <section className="process" aria-labelledby="process-title">
          <div className="process-head">
            <h2 id="process-title">How an answer is made</h2>
            <p>Five steps, all of them running on your own server. Nothing here is decoration: these are the real settings.</p>
          </div>
          <ol className="process-list">
            {STEPS.map((step, i) => (
              <li key={step.title} style={{ '--d': `${i * 60}ms` }}>
                <span className="process-n num">{i + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="refusal">
          <p className="refusal-lead">And when the documents don’t say, neither does it.</p>
          <blockquote>“{PIPELINE.refusal}”</blockquote>
          <p className="refusal-note">That is the exact sentence Northstar returns when no passage supports an answer. It won’t fill the gap from general knowledge.</p>
        </section>

        <section className="finale">
          <h2>Your knowledge universe starts here.</h2>
          <button className="btn btn-primary btn-lg" onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); enter() }}>Enter your knowledge space</button>
        </section>
      </main>

      <footer className="l-foot">
        <span>Northstar</span>
        <span>FastAPI, pgvector, {PIPELINE.embedding}</span>
      </footer>
    </div>
  )
}
