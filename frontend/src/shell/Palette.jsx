import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, CornerDownLeft, FileText, FileUp, House, Library, MessageSquare, Plus, RefreshCw, Search, Settings, Telescope, Waypoints,
} from 'lucide-react'
import { navigate } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { stem } from '../lib/format'
import { useUI } from './ui'

function score(text, q) {
  const t = text.toLowerCase()
  if (!q) return 1
  if (t.startsWith(q)) return 3
  if (t.includes(` ${q}`)) return 2
  if (t.includes(q)) return 1
  // loose subsequence
  let i = 0
  for (const ch of t) if (ch === q[i]) i += 1
  return i === q.length ? 0.5 : 0
}

export default function Palette({ onClose }) {
  const { chats, documents, sources, refreshAll, toast } = useWorkspace()
  const { openUpload } = useUI()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef(null)
  const list = useRef(null)

  const actions = useMemo(() => [
    { group: 'Actions', label: 'New chat', icon: Plus, run: () => navigate('/chat') },
    { group: 'Actions', label: 'Add documents', icon: FileUp, run: () => openUpload() },
    { group: 'Actions', label: 'Reload workspace data', icon: RefreshCw, run: () => refreshAll().then(() => toast('Workspace reloaded.', 'success')) },
    { group: 'Go to', label: 'Knowledge home', icon: House, run: () => navigate('/space') },
    { group: 'Go to', label: 'Collections', icon: Library, run: () => navigate('/collections') },
    { group: 'Go to', label: 'Documents', icon: FileText, run: () => navigate('/documents') },
    { group: 'Go to', label: 'Knowledge graph', icon: Waypoints, run: () => navigate('/graph') },
    { group: 'Go to', label: 'Activity', icon: Activity, run: () => navigate('/activity') },
    { group: 'Go to', label: 'Settings', icon: Settings, run: () => navigate('/settings') },
    { group: 'Go to', label: 'The universe', icon: Telescope, run: () => navigate('/') },
  ], [openUpload, refreshAll, toast])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pool = [
      ...actions,
      ...chats.map((c) => ({ group: 'Conversations', label: c.title, icon: MessageSquare, run: () => navigate(`/chat/${c.id}`) })),
      ...documents.map((d) => ({ group: 'Documents', label: stem(d.name), hint: d.source, icon: FileText, run: () => navigate(`/documents/${d.id}`) })),
      ...sources.map((s) => ({ group: 'Collections', label: s.name, hint: s.connected ? 'connected' : 'disconnected', icon: Library, run: () => navigate('/collections') })),
    ]
    const ranked = pool
      .map((item) => ({ item, s: score(item.label, q) }))
      .filter(({ s, item }) => (q ? s > 0 : item.group === 'Actions' || item.group === 'Go to' || item.group === 'Conversations'))
      .sort((a, b) => b.s - a.s)
      .map(({ item }) => item)
    const capped = []
    const counts = {}
    for (const item of ranked) {
      counts[item.group] = (counts[item.group] || 0) + 1
      if (counts[item.group] <= (q ? 6 : item.group === 'Conversations' ? 5 : 10)) capped.push(item)
    }
    const order = ['Actions', 'Go to', 'Conversations', 'Documents', 'Collections']
    return capped.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group))
  }, [query, actions, chats, documents, sources])

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => setIndex(0), [query])
  useEffect(() => {
    list.current?.querySelector(`[data-i="${index}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const run = (item) => {
    onClose()
    item?.run()
  }

  const onKey = (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setIndex((i) => Math.max(i - 1, 0)) }
    if (event.key === 'Enter') { event.preventDefault(); run(results[index]) }
    if (event.key === 'Escape') { event.preventDefault(); onClose() }
  }

  return (
    <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search and commands">
        <div className="palette-input">
          <Search size={17} />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search conversations, documents, or type a command"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={results.length ? `pal-${index}` : undefined}
          />
          <kbd>esc</kbd>
        </div>
        <ul id="palette-list" ref={list} className="palette-list" role="listbox">
          {results.length === 0 && <li className="palette-empty">Nothing matches “{query}”.</li>}
          {results.map((item, i) => {
            const Icon = item.icon
            const header = item.group !== results[i - 1]?.group ? item.group : null
            return (
              <li key={`${item.group}-${item.label}-${i}`} role="presentation">
                {header && <div className="palette-group">{header}</div>}
                <button
                  id={`pal-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={i === index}
                  className={`${i === index ? 'is-active' : ''} ${item.group === 'Documents' ? 'is-doc' : ''}`}
                  onMouseMove={() => setIndex(i)}
                  onClick={() => run(item)}
                >
                  <Icon size={16} />
                  <span className="palette-label">{item.label}</span>
                  {item.hint && <span className="palette-hint">{item.hint}</span>}
                  {i === index && <CornerDownLeft size={14} className="palette-enter" />}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
