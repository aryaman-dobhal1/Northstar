import { useEffect, useState } from 'react'
import { FolderPlus, Plus } from 'lucide-react'
import { api } from '../lib/api'
import { Link } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { plural, stem } from '../lib/format'
import { useUI } from '../shell/ui'
import { Dialog } from '../shell/Dialog'
import Progress, { stageOf } from './Progress'

const slugify = (v) => v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

function CreateCollection({ onClose }) {
  const { refreshSources, toast } = useWorkspace()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [touched, setTouched] = useState(false)
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const finalSlug = touched ? slug : slugify(name)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.createSource({ name: name.trim(), slug: finalSlug, description: description.trim() })
      await refreshSources()
      toast(`${name.trim()} created.`, 'success')
      onClose()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Dialog title="New collection" onClose={() => !busy && onClose()}>
      <form onSubmit={submit}>
        <label className="label" htmlFor="c-name">Name</label>
        <input id="c-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Course notes" maxLength={80} required />
        <label className="label" htmlFor="c-slug">Short name for links</label>
        <input id="c-slug" className="field" value={finalSlug} onChange={(e) => { setTouched(true); setSlug(e.target.value) }} pattern="[a-z0-9-]+" title="Lowercase letters, numbers and hyphens" required />
        <label className="label" htmlFor="c-desc">What goes in it (optional)</label>
        <textarea id="c-desc" className="field" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !name.trim() || !finalSlug}>Create collection</button>
        </div>
      </form>
    </Dialog>
  )
}

function Switch({ on, onChange, label, busy }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'is-on' : ''}`} onClick={onChange} disabled={busy}>
      <span />
    </button>
  )
}

export default function Collections() {
  const { sources, documents, loaded, status, config, refreshSources, toast } = useWorkspace()
  const editable = status === 'online' && config.collections_editable !== false
  const { openUpload } = useUI()
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(null)

  useEffect(() => { document.title = 'Collections · Northstar' }, [])

  const toggle = async (source) => {
    setBusy(source.id)
    try {
      await api.connectSource(source.id, !source.connected)
      await refreshSources()
      toast(source.connected ? `${source.name} disconnected. It won’t be searched.` : `${source.name} connected. It will be searched.`, 'success')
    } catch (error) {
      toast(error.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Collections</h1>
          <p>{editable ? 'Groups of documents. Only connected collections are searched when you ask a question.' : 'Groups of documents. In this demo the collections are fixed; add your own documents to any of them.'}</p>
        </div>
        {editable && <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} />New collection</button>}
      </header>

      {loaded && status === 'online' && sources.length === 0 ? (
        <div className="empty">
          <FolderPlus size={28} />
          <h2>Give your knowledge a place to grow.</h2>
          <p>Create a collection, then add documents to it.</p>
          {editable && <button className="btn btn-primary" onClick={() => setCreating(true)}>New collection</button>}
        </div>
      ) : (
        <div className="collections">
          {sources.map((s, i) => {
            const docs = documents.filter((d) => d.source_id === s.id)
            return (
              <section key={s.id} className={`collection ${s.connected ? '' : 'is-off'}`} style={{ '--hue': ['var(--blue)', 'var(--violet)', 'var(--cyan)', 'var(--warm)'][i % 4] }}>
                <div className="collection-head">
                  <span className="collection-mark" aria-hidden="true" />
                  <div className="collection-title">
                    <h2>{s.name}</h2>
                    {s.description && <p>{s.description}</p>}
                  </div>
                  <div className="collection-switch">
                    <span>{s.connected ? 'Connected' : 'Disconnected'}</span>
                    {editable && <Switch on={s.connected} onChange={() => toggle(s)} busy={busy === s.id} label={`${s.name} connected`} />}
                  </div>
                </div>
                <p className="collection-count num">{plural(s.records, 'document')}, {plural(s.chunks, 'searchable passage')}</p>
                {docs.length > 0 ? (
                  <ul className="collection-docs">
                    {docs.map((d) => (
                      <li key={d.id}>
                        <Link to={`/documents/${d.id}`}>
                          <span className="cd-name">{stem(d.name)}</span>
                          <span className="cd-type">{d.type}</span>
                          <Progress doc={d} compact />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="collection-empty">No documents yet.</p>
                )}
                <div className="collection-foot">
                  <button className="btn btn-ghost btn-sm" onClick={() => openUpload([], s.id)} disabled={!s.connected} title={s.connected ? undefined : 'Connect this collection to add documents'}>
                    Add documents here
                  </button>
                  {docs.some((d) => stageOf(d) === 'failed') && <span className="collection-warn">Some documents failed to index</span>}
                </div>
              </section>
            )
          })}
        </div>
      )}
      {creating && <CreateCollection onClose={() => setCreating(false)} />}
    </div>
  )
}
