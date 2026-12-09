import { useEffect, useMemo, useState } from 'react'
import { FileText, LayoutGrid, List, Plus, Search } from 'lucide-react'
import { Link } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { useLocal } from '../lib/local'
import { ago, stem } from '../lib/format'
import { useUI } from '../shell/ui'
import Progress, { STAGE_LABEL, stageOf } from './Progress'

const SORTS = {
  recent: { label: 'Recently changed', fn: (a, b) => new Date(b.updated_at) - new Date(a.updated_at) },
  name: { label: 'Name', fn: (a, b) => a.name.localeCompare(b.name) },
  passages: { label: 'Most passages', fn: (a, b) => (b.chunks || 0) - (a.chunks || 0) },
}

export default function Documents() {
  const { documents, sources, loaded, status } = useWorkspace()
  const { openUpload } = useUI()
  const [layout, setLayout] = useLocal('docLayout', 'list')
  const [query, setQuery] = useState('')
  const [collection, setCollection] = useState('all')
  const [stage, setStage] = useState('all')
  const [sort, setSort] = useState('recent')

  useEffect(() => { document.title = 'Documents · Northstar' }, [])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return documents
      .filter((d) => !q || d.name.toLowerCase().includes(q))
      .filter((d) => collection === 'all' || d.source_id === Number(collection))
      .filter((d) => stage === 'all' || stageOf(d) === stage)
      .sort(SORTS[sort].fn)
  }, [documents, query, collection, stage, sort])

  const counts = useMemo(() => documents.reduce((acc, d) => ({ ...acc, [stageOf(d)]: (acc[stageOf(d)] || 0) + 1 }), {}), [documents])

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Documents</h1>
          <p>Every file Northstar can read from, with its indexing status and the number of passages it was divided into.</p>
        </div>
        <button className="btn btn-primary" onClick={() => openUpload()}><Plus size={16} />Add documents</button>
      </header>

      {loaded && status === 'online' && documents.length === 0 ? (
        <div className="empty">
          <FileText size={28} />
          <h2>Give your knowledge a place to grow.</h2>
          <p>Add PDF or Word files, or drop them anywhere in this window.</p>
          <button className="btn btn-primary" onClick={() => openUpload()}>Add documents</button>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <div className="toolbar-search">
              <Search size={15} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name" aria-label="Search documents" />
            </div>
            <select className="field field-sm" value={collection} onChange={(e) => setCollection(e.target.value)} aria-label="Collection">
              <option value="all">All collections</option>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <div className="segmented" role="group" aria-label="Status">
              {['all', 'ready', 'running', 'queued', 'failed'].filter((k) => k === 'all' || counts[k]).map((k) => (
                <button key={k} aria-pressed={stage === k} onClick={() => setStage(k)}>
                  {k === 'all' ? 'All' : STAGE_LABEL[k]} <span className="num">{k === 'all' ? documents.length : counts[k]}</span>
                </button>
              ))}
            </div>
            <select className="field field-sm" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <div className="segmented" role="group" aria-label="Layout">
              <button aria-pressed={layout === 'list'} onClick={() => setLayout('list')} aria-label="List"><List size={15} /></button>
              <button aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')} aria-label="Grid"><LayoutGrid size={15} /></button>
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="filter-empty">No document matches these filters.</p>
          ) : layout === 'list' ? (
            <div className="doc-table" role="table" aria-label="Documents">
              <div className="doc-tr doc-th" role="row">
                <span role="columnheader">Name</span>
                <span role="columnheader">Collection</span>
                <span role="columnheader">Version</span>
                <span role="columnheader">Status</span>
                <span role="columnheader">Changed</span>
              </div>
              {shown.map((d) => (
                <Link key={d.id} to={`/documents/${d.id}`} className="doc-tr" role="row">
                  <span role="cell" className="doc-name"><span className="doc-type">{d.type}</span>{stem(d.name)}{d.shared && <span className="doc-sample">Sample</span>}</span>
                  <span role="cell" className="doc-muted">{d.source}</span>
                  <span role="cell" className="doc-muted num">v{d.version}</span>
                  <span role="cell"><Progress doc={d} compact /></span>
                  <span role="cell" className="doc-muted">{ago(d.updated_at)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <ul className="doc-grid">
              {shown.map((d) => (
                <li key={d.id}>
                  <Link to={`/documents/${d.id}`} className={`doc-card is-${stageOf(d)}`}>
                    <span className="doc-type">{d.type}</span>
                    <strong>{stem(d.name)}</strong>
                    <span className="doc-muted">{d.source}, v{d.version}{d.shared ? ', sample' : ''}</span>
                    <Progress doc={d} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
