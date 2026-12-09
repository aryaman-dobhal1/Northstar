import { useEffect, useState } from 'react'
import { API_BASE, PIPELINE, api } from '../lib/api'
import { useWorkspace } from '../lib/store'

function Row({ title, text, children }) {
  return (
    <div className="set-row">
      <div>
        <strong>{title}</strong>
        {text && <p>{text}</p>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  )
}

export default function Settings() {
  const { status, config, topK, setTopK, sources, scope, setScope, refreshAll, toast } = useWorkspace()
  const [ping, setPing] = useState(null)
  useEffect(() => { document.title = 'Settings · Northstar' }, [])

  const test = async () => {
    const t = performance.now()
    try {
      const r = await api.ping()
      setPing({ ok: true, ms: Math.round(performance.now() - t), version: r.version })
      refreshAll()
    } catch (error) {
      setPing({ ok: false, text: error.message })
    }
  }

  const clearLocal = () => {
    Object.keys(localStorage).filter((k) => k.startsWith('northstar:')).forEach((k) => localStorage.removeItem(k))
    toast('Preferences in this browser were cleared. Reloading.', 'success')
    setTimeout(() => window.location.reload(), 800)
  }

  return (
    <div className="view settings">
      <header className="view-head">
        <div>
          <h1>Settings</h1>
          <p>Preferences are kept in this browser. Server settings are read-only here.</p>
        </div>
      </header>

      <section className="set-group">
        <h2>Asking questions</h2>
        <Row title="Passages to consider" text="How many of the closest passages each question may use, from 1 to 20. Fewer is faster and more focused.">
          <input type="range" min={1} max={20} value={topK} onChange={(e) => setTopK(Number(e.target.value))} aria-label="Passages to consider" />
          <output className="num">{topK}</output>
        </Row>
        <Row title="Collections to search" text={scope.length ? `${scope.length} chosen. Change this from the composer.` : 'Every connected collection. Choose specific ones from the composer.'}>
          {scope.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setScope([])}>Search all again</button>}
        </Row>
      </section>

      <section className="set-group">
        <h2>Server</h2>
        <Row title="Address" text="Set with VITE_API_BASE_URL when the app is built.">
          <code>{API_BASE}</code>
        </Row>
        <Row title="Connection" text={ping ? (ping.ok ? `Answered in ${ping.ms} ms${ping.version ? `, API ${ping.version}` : ''}.` : ping.text) : `Currently ${status}.`}>
          <button className="btn btn-ghost btn-sm" onClick={test}>Test connection</button>
        </Row>
        <Row title="Collections" text={`${sources.filter((s) => s.connected).length} of ${sources.length} connected.`} />
      </section>

      {config.demo && (
        <section className="set-group">
          <h2>This demo</h2>
          <p className="set-note">This server is a public demo. Your conversations and uploads are tied to this browser and nobody else sees them. The sample documents are shared and read-only.</p>
          <dl className="facts">
            <div><dt>Questions</dt><dd className="num">{config.questions_per_hour} an hour, up to {config.max_message_chars} characters each</dd></div>
            <div><dt>Uploads</dt><dd className="num">{config.uploads_per_day} a day, up to {config.max_upload_mb} MB and {config.max_pages} pages each</dd></div>
            <div><dt>Kept for</dt><dd className="num">Uploads {config.upload_ttl_hours} hours, conversations {config.chat_ttl_days} days</dd></div>
            <div><dt>Hosting</dt><dd>Sleeps when idle; the first request after a quiet spell takes up to a minute</dd></div>
          </dl>
        </section>
      )}

      <section className="set-group">
        <h2>How the server is configured</h2>
        <p className="set-note">These values are set in the backend code and are listed so the numbers in the app make sense.</p>
        <dl className="facts">
          <div><dt>Embedding model</dt><dd>{PIPELINE.embedding}, {PIPELINE.dimensions} dimensions</dd></div>
          <div><dt>Passage size</dt><dd className="num">{PIPELINE.chunkSize} characters, {PIPELINE.chunkOverlap} overlap</dd></div>
          <div><dt>Similarity floor</dt><dd className="num">{PIPELINE.threshold}</dd></div>
          <div><dt>File types</dt><dd>PDF, DOCX (with OCR for scanned pages)</dd></div>
          <div><dt>Vector store</dt><dd>PostgreSQL with pgvector</dd></div>
        </dl>
      </section>

      <section className="set-group">
        <h2>This browser</h2>
        <Row title="Reset preferences" text="Clears pinned conversations, layout choices and question settings stored here. Nothing on the server changes.">
          <button className="btn btn-danger btn-sm" onClick={clearLocal}>Reset</button>
        </Row>
      </section>
    </div>
  )
}
