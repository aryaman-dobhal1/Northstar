import { useEffect, useState } from 'react'
import { ArrowUp, FileText, MessageSquare } from 'lucide-react'
import { Link, navigate } from '../lib/router'
import { useWorkspace, isIngesting } from '../lib/store'
import { ago, plural, stem } from '../lib/format'
import { useUI } from '../shell/ui'
import Progress from './Progress'

export default function Home() {
  const { loaded, status, sources, documents, chats, totals, refreshAll } = useWorkspace()
  const { openUpload } = useUI()
  const [q, setQ] = useState('')

  useEffect(() => { document.title = 'Knowledge home · Northstar' }, [])

  const ask = (event) => {
    event.preventDefault()
    if (!q.trim()) return
    sessionStorage.setItem('northstar:ask', q.trim())
    navigate('/chat')
  }

  const working = documents.filter(isIngesting)
  const failed = documents.filter((d) => d.status === 'error')

  if (loaded && status === 'online' && documents.length === 0) {
    return (
      <div className="view view-center">
        <div className="empty empty-hero">
          <h1>Your knowledge universe starts here.</h1>
          <p>Add a PDF or Word document to {sources.length ? `one of your ${plural(sources.length, 'collection')}` : 'a collection'}. Northstar reads it page by page, then answers questions from it with the passages attached.</p>
          <div className="empty-actions">
            <button className="btn btn-primary" onClick={() => openUpload()}>Add documents</button>
            <Link to="/collections" className="btn btn-ghost">See collections</Link>
          </div>
        </div>
      </div>
    )
  }

  if (loaded && status === 'offline') {
    return (
      <div className="view view-center">
        <div className="empty empty-hero">
          <h1>Your workspace will appear once the server is reachable.</h1>
          <p>Northstar couldn’t connect to the knowledge server. Check that the API is running, then try again.</p>
          <div className="empty-actions">
            <button className="btn btn-primary" onClick={refreshAll}>Try again</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="view home">
      <section className="home-lede">
        {status === 'online' ? (
          <h1 className="lede">
            {plural(totals.connected, 'connected collection')} {totals.connected === 1 ? 'holds' : 'hold'} <em>{plural(totals.documents, 'document')}</em>, divided into <em>{plural(totals.chunks, 'passage')}</em> you can ask about.
          </h1>
        ) : (
          <h1 className="lede">{loaded ? 'Your workspace will appear here once the server is reachable.' : 'Opening your workspace…'}</h1>
        )}
        <form className="home-ask" onSubmit={ask}>
          <label htmlFor="home-ask" className="sr-only">Ask a question</label>
          <input id="home-ask" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask your documents anything" autoComplete="off" />
          <button className="send" disabled={!q.trim()} aria-label="Ask"><ArrowUp size={18} /></button>
        </form>
      </section>

      {(working.length > 0 || failed.length > 0) && (
        <section className="home-block">
          <h2>{working.length ? 'Indexing' : 'Needs attention'}</h2>
          <ul className="home-list">
            {working.map((d) => (
              <li key={d.id}>
                <Link to={`/documents/${d.id}`} className="home-row">
                  <FileText size={16} />
                  <span className="home-row-title is-doc">{stem(d.name)}</span>
                  <Progress doc={d} compact />
                </Link>
              </li>
            ))}
            {failed.map((d) => (
              <li key={d.id}>
                <Link to={`/documents/${d.id}`} className="home-row is-error">
                  <FileText size={16} />
                  <span className="home-row-title is-doc">{stem(d.name)}</span>
                  <span className="home-row-meta">Indexing failed. Open to retry.</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="home-grid">
        <section className="home-block">
          <div className="home-block-head">
            <h2>Recent conversations</h2>
            <Link to="/chat" className="btn btn-quiet btn-sm">New chat</Link>
          </div>
          {chats.length ? (
            <ul className="home-list">
              {chats.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <Link to={`/chat/${c.id}`} className="home-row">
                    <MessageSquare size={16} />
                    <span className="home-row-title">{c.title}</span>
                    <span className="home-row-meta">{ago(c.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="home-empty">Every great question starts somewhere. Ask one above.</p>
          )}
        </section>

        <section className="home-block">
          <div className="home-block-head">
            <h2>Recently changed documents</h2>
            <Link to="/documents" className="btn btn-quiet btn-sm">All documents</Link>
          </div>
          <ul className="home-list">
            {documents.slice(0, 6).map((d) => (
              <li key={d.id}>
                <Link to={`/documents/${d.id}`} className="home-row">
                  <FileText size={16} />
                  <span className="home-row-title is-doc">{stem(d.name)}</span>
                  <span className="home-row-meta">{d.source}, {ago(d.updated_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
