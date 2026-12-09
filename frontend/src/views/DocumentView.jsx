import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, RotateCcw, Trash2, Upload } from 'lucide-react'
import { api } from '../lib/api'
import { Link, navigate } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { useCitations } from '../lib/citations'
import { ago, day, plural, stem, time, tidy } from '../lib/format'
import { useUI } from '../shell/ui'
import { Confirm } from '../shell/Dialog'
import { SimilarityBar, locate } from '../shell/Inspector'
import { stageOf } from './Progress'

function Pipeline({ doc, version }) {
  const stage = stageOf(doc)
  const total = doc.total_units || 0
  const done = Math.min(doc.processed_units || 0, total)
  const unit = doc.type === 'PDF' ? 'page' : 'section'
  const steps = [
    { key: 'received', title: 'Received', text: version ? `Version ${version.version} stored ${ago(version.created_at)}` : 'File stored', state: 'done' },
    { key: 'queued', title: 'Queued', text: 'Waiting for the background worker', state: stage === 'queued' ? 'now' : 'done' },
    {
      key: 'reading',
      title: 'Reading and indexing',
      text: total
        ? `${done} of ${plural(total, unit)} read, divided into passages and fingerprinted.${doc.version > 1 ? ` Unchanged ${unit}s from the previous version are reused.` : ''}`
        : `Each ${unit} is read, divided into passages and fingerprinted.`,
      state: stage === 'running' ? 'now' : stage === 'queued' ? 'todo' : stage === 'failed' ? 'failed' : 'done',
      bar: (stage === 'running' || stage === 'failed') && total ? done / total : null,
    },
    {
      key: 'ready',
      title: stage === 'failed' ? 'Stopped' : 'Searchable',
      text: stage === 'failed' ? doc.error || 'Indexing stopped with an error.' : stage === 'ready' ? `${plural(doc.chunks, 'passage')} can now be found by questions` : 'Not yet',
      state: stage === 'ready' ? 'done' : stage === 'failed' ? 'failed' : 'todo',
    },
  ]
  return (
    <ol className="pipeline" aria-label="Indexing pipeline">
      {steps.map((s) => (
        <li key={s.key} className={`pipe is-${s.state}`}>
          <span className="pipe-dot" aria-hidden="true" />
          <div>
            <strong>{s.title}</strong>
            <p>{s.text}</p>
            {s.bar != null && (
              <span className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total}`}>
                <span style={{ width: `${s.bar * 100}%` }} />
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}

export default function DocumentView({ id }) {
  const { documents, loaded, refreshDocuments, refreshSources, toast } = useWorkspace()
  const { openUpload } = useUI()
  const doc = documents.find((d) => d.id === id)
  const [versions, setVersions] = useState([])
  const [confirm, setConfirm] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const { citations, loading, scanned, total } = useCitations()

  const stage = doc ? stageOf(doc) : null
  const loadVersions = useCallback(() => api.versions(id).then(setVersions).catch(() => {}), [id])

  useEffect(() => { loadVersions() }, [loadVersions, stage, doc?.processed_units])
  useEffect(() => { if (doc) document.title = `${stem(doc.name)} · Northstar` }, [doc])

  const cited = useMemo(() => citations.filter((c) => c.source.document_id === id), [citations, id])
  const passages = useMemo(() => {
    const map = new Map()
    cited.forEach((c) => {
      const key = `${c.source.version}-${c.source.chunk}-${c.source.unit}`
      if (!map.has(key)) map.set(key, { source: c.source, uses: [] })
      map.get(key).uses.push(c)
    })
    return [...map.values()].sort((a, b) => (a.source.page ?? a.source.unit) - (b.source.page ?? b.source.unit) || a.source.chunk - b.source.chunk)
  }, [cited])

  if (!doc) {
    return (
      <div className="view view-center">
        <div className="empty">
          <h1>{loaded ? 'This document isn’t in your workspace.' : 'Loading…'}</h1>
          {loaded && <Link to="/documents" className="btn btn-ghost">Back to documents</Link>}
        </div>
      </div>
    )
  }

  const retry = async () => {
    setRetrying(true)
    try {
      const r = await api.retry(doc.id)
      toast(`Retrying from ${r.resume_from_unit ? `${doc.type === 'PDF' ? 'page' : 'section'} ${r.resume_from_unit + 1}` : 'the start'}.`, 'success')
      await refreshDocuments()
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setRetrying(false)
    }
  }

  const remove = async () => {
    try {
      await api.deleteDocument(doc.filename)
      toast(`${stem(doc.name)} deleted.`, 'success')
      navigate('/documents', { replace: true })
      await Promise.all([refreshDocuments(), refreshSources()])
    } catch (error) {
      toast(error.message, 'error')
      throw error
    }
  }

  return (
    <div className="view doc-view">
      <Link to="/documents" className="back"><ChevronLeft size={16} />Documents</Link>
      <header className="doc-hero">
        <span className="doc-type">{doc.type}</span>
        <h1>{stem(doc.name)}</h1>
        <p className="doc-hero-meta">
          {doc.filename} in <Link to="/collections">{doc.source}</Link>. Version {doc.version}, changed {ago(doc.updated_at)}.
        </p>
        {doc.shared ? (
          <p className="doc-version-note">A sample document, shared with every visitor to this demo. It can be read and asked about but not changed.</p>
        ) : (
        <>
        <div className="doc-hero-actions">
          {stage === 'failed' && <button className="btn btn-primary btn-sm" onClick={retry} disabled={retrying}><RotateCcw size={14} />Retry from checkpoint</button>}
          <button className="btn btn-ghost btn-sm" onClick={() => openUpload([], doc.source_id)}><Upload size={14} />Add a new version</button>
          <button className="btn btn-danger btn-sm" onClick={() => setConfirm(true)} disabled={stage === 'running' || stage === 'queued'} title={stage === 'running' || stage === 'queued' ? 'Wait for indexing to finish' : undefined}><Trash2 size={14} />Delete</button>
        </div>
        <p className="doc-version-note">To add a new version, upload a file with the same name, {doc.filename}, to {doc.source}.</p>
        </>
        )}
      </header>

      <div className="doc-columns">
        <section className="doc-section">
          <h2>Indexing</h2>
          <Pipeline doc={doc} version={versions.find((v) => v.current) || versions[0]} />
        </section>

        <section className="doc-section">
          <h2>Versions</h2>
          {versions.length ? (
            <ol className="versions">
              {versions.map((v) => (
                <li key={v.id} className={v.current ? 'is-current' : ''}>
                  <span className="v-num num">v{v.version}</span>
                  <span className="v-body">
                    <strong>{v.current ? 'In use for answers' : v.status === 'ready' ? 'Superseded' : v.status === 'failed' ? 'Failed' : v.status === 'processing' ? 'Indexing' : 'Queued'}</strong>
                    <span className="num">{v.processed_units} of {plural(v.total_units, doc.type === 'PDF' ? 'page' : 'section')} read, added {day(v.created_at)} at {time(v.created_at)}</span>
                    <code title="SHA-256 of the file">{v.content_hash.slice(0, 12)}</code>
                  </span>
                </li>
              ))}
            </ol>
          ) : <p className="doc-muted">Loading versions…</p>}
        </section>
      </div>

      <section className="doc-section">
        <h2>Passages your conversations have used</h2>
        <p className="doc-muted section-note">
          {loading ? 'Reading your recent conversations…' : `Searched ${scanned === total ? `all ${plural(scanned, 'conversation')}` : `your ${scanned} most recent conversations of ${total}`}. Only passages that answers cited are shown; Northstar doesn’t expose the full text of a document.`}
        </p>
        {!loading && passages.length === 0 && <p className="home-empty">No answer has cited this document yet.</p>}
        <ul className="reader">
          {passages.map(({ source, uses }) => (
            <li key={`${source.version}-${source.unit}-${source.chunk}`} className="reader-item">
              <div className="reader-meta">
                <span>{locate(source)}</span>
                <SimilarityBar value={Math.max(...uses.map((u) => u.source.similarity))} />
              </div>
              <blockquote>{tidy(source.content)}</blockquote>
              <p className="reader-uses">
                Used in {uses.slice(0, 3).map((u, i) => (
                  <span key={`${u.chat.id}-${u.message.id}`}>{i > 0 && ', '}<Link to={`/chat/${u.chat.id}`}>{u.chat.title}</Link></span>
                ))}{uses.length > 3 ? ` and ${uses.length - 3} more` : ''}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {confirm && (
        <Confirm
          title="Delete this document?"
          body={`${doc.filename}, every version and all ${plural(doc.chunks, 'passage')} will be removed. Past answers keep their copied passages.`}
          action="Delete document"
          onConfirm={remove}
          onClose={() => setConfirm(false)}
        />
      )}
    </div>
  )
}
