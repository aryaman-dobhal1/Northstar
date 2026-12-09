import { useEffect, useMemo, useState } from 'react'
import { FileText, MessageSquare, RefreshCw } from 'lucide-react'
import { Link } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { day, stem, time, toDate } from '../lib/format'
import { stageOf } from './Progress'

// Built only from timestamps the server returns: when conversations were
// started, when documents were first added, and when they last changed.
function dayLabel(date) {
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = Math.round((start(new Date()) - start(date)) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return day(date)
}

export default function Activity() {
  const { chats, documents } = useWorkspace()
  const [kind, setKind] = useState('all')
  useEffect(() => { document.title = 'Activity · Northstar' }, [])

  const days = useMemo(() => {
    const events = []
    chats.forEach((c) => events.push({ at: toDate(c.created_at), kind: 'chat', icon: MessageSquare, text: <>Started <Link to={`/chat/${c.id}`}>{c.title}</Link></> }))
    documents.forEach((d) => {
      const created = toDate(d.created_at)
      const updated = toDate(d.updated_at)
      events.push({ at: created, kind: 'document', icon: FileText, text: <>Added <Link className="tl-doc" to={`/documents/${d.id}`}>{stem(d.name)}</Link> to {d.source}</> })
      if (updated && created && updated - created > 60000) {
        const stage = stageOf(d)
        const verb = stage === 'failed' ? 'Indexing stopped for' : stage === 'ready' ? (d.version > 1 ? `Version ${d.version} ready for` : 'Finished indexing') : 'Indexing'
        events.push({ at: updated, kind: 'document', icon: RefreshCw, text: <>{verb} <Link className="tl-doc" to={`/documents/${d.id}`}>{stem(d.name)}</Link></>, tone: stage === 'failed' ? 'error' : undefined })
      }
    })
    const filtered = events.filter((e) => e.at && (kind === 'all' || e.kind === kind)).sort((a, b) => b.at - a.at)
    const groups = []
    filtered.forEach((e) => {
      const label = dayLabel(e.at)
      if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, items: [] })
      groups[groups.length - 1].items.push(e)
    })
    return groups
  }, [chats, documents, kind])

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h1>Activity</h1>
          <p>What happened in this workspace, newest first.</p>
        </div>
        <div className="segmented" role="group" aria-label="Show">
          {[['all', 'Everything'], ['chat', 'Conversations'], ['document', 'Documents']].map(([k, l]) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
      </header>
      {days.length === 0 ? (
        <p className="home-empty">Nothing has happened yet. Every great question starts somewhere.</p>
      ) : (
        <div className="timeline">
          {days.map((g) => (
            <section key={g.label} className="tl-day">
              <h2>{g.label}</h2>
              <ol>
                {g.items.map((e, i) => {
                  const Icon = e.icon
                  return (
                    <li key={i} className={e.tone ? `is-${e.tone}` : ''}>
                      <span className="tl-time num">{time(e.at)}</span>
                      <Icon size={15} />
                      <span className="tl-text">{e.text}</span>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
