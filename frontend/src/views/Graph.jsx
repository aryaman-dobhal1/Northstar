import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { useCitations } from '../lib/citations'
import { plural, stem } from '../lib/format'

// Every node and edge here comes from stored data:
//   collection ── document   the document belongs to that collection (/documents)
//   document ── conversation  an answer in that conversation cited the document (saved sources)

const HUES = ['#648BFF', '#9B7BFF', '#5CE1E6', '#D6B98C']

function build(sources, documents, citations, withChats) {
  const nodes = []
  const links = []
  const byId = new Map()
  const add = (n) => { byId.set(n.id, n); nodes.push(n) }
  sources.forEach((s, i) => add({ id: `s${s.id}`, kind: 'collection', label: s.name, hue: HUES[i % 4], ref: s, r: 13 }))
  documents.forEach((d) => {
    const parent = byId.get(`s${d.source_id}`)
    add({ id: `d${d.id}`, kind: 'document', label: stem(d.name), hue: parent?.hue || '#9299A8', ref: d, r: 5 + Math.sqrt(d.chunks || 0) * 0.9 })
    if (parent) links.push({ source: parent.id, target: `d${d.id}`, kind: 'member', weight: 1 })
  })
  if (withChats) {
    const weights = new Map()
    citations.forEach((c) => {
      if (!byId.has(`d${c.source.document_id}`)) return
      if (!byId.has(`c${c.chat.id}`)) add({ id: `c${c.chat.id}`, kind: 'chat', label: c.chat.title, hue: '#F4F3EF', ref: c.chat, r: 4 })
      const key = `c${c.chat.id}|d${c.source.document_id}`
      weights.set(key, (weights.get(key) || 0) + 1)
    })
    weights.forEach((weight, key) => {
      const [a, b] = key.split('|')
      links.push({ source: a, target: b, kind: 'cited', weight })
    })
  }
  return { nodes, links, byId }
}

function simulate(nodes, links, width, height) {
  const cx = width / 2
  const cy = height / 2
  nodes.forEach((n, i) => {
    if (n.x == null) {
      const a = (i / nodes.length) * Math.PI * 2
      const r = n.kind === 'collection' ? 90 : n.kind === 'document' ? 170 : 260
      n.x = cx + Math.cos(a) * r
      n.y = cy + Math.sin(a) * r
      n.vx = 0
      n.vy = 0
    }
  })
  const index = new Map(nodes.map((n) => [n.id, n]))
  return (alpha) => {
    for (let i = 0; i < nodes.length; i += 1) {
      const a = nodes[i]
      for (let j = i + 1; j < nodes.length; j += 1) {
        const b = nodes[j]
        let dx = b.x - a.x
        let dy = b.y - a.y
        let d2 = dx * dx + dy * dy
        if (d2 < 1) { dx = Math.random(); dy = Math.random(); d2 = 1 }
        const f = (-700 * alpha) / Math.max(Math.sqrt(d2), 20)
        const d = Math.sqrt(d2)
        a.vx += (dx / d) * f; a.vy += (dy / d) * f
        b.vx -= (dx / d) * f; b.vy -= (dy / d) * f
      }
    }
    links.forEach((l) => {
      const a = index.get(l.source)
      const b = index.get(l.target)
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.sqrt(dx * dx + dy * dy) || 1
      const rest = l.kind === 'member' ? 110 : 150
      const k = (d - rest) * 0.04 * alpha
      a.vx += (dx / d) * k; a.vy += (dy / d) * k
      b.vx -= (dx / d) * k; b.vy -= (dy / d) * k
    })
    nodes.forEach((n) => {
      if (n.fixed) { n.vx = 0; n.vy = 0; return }
      n.vx += (cx - n.x) * 0.004 * alpha
      n.vy += (cy - n.y) * 0.006 * alpha
      n.vx *= 0.6
      n.vy *= 0.6
      n.x += n.vx
      n.y += n.vy
    })
  }
}

export default function Graph() {
  const { sources, documents, loaded, status } = useWorkspace()
  const { citations, loading, scanned, total } = useCitations()
  const [withChats, setWithChats] = useState(true)
  const [hover, setHover] = useState(null)
  const [selected, setSelected] = useState(null)
  const [asList, setAsList] = useState(false)
  const [, setFrame] = useState(0)
  const [view, setView] = useState({ x: 0, y: 0, k: 1 })
  const svg = useRef(null)
  const size = useRef({ w: 900, h: 600 })
  const drag = useRef(null)
  const reheat = useRef(null)

  useEffect(() => { document.title = 'Knowledge graph · Northstar' }, [])

  const graph = useMemo(() => build(sources, documents, citations, withChats), [sources, documents, citations, withChats])

  useEffect(() => {
    const el = svg.current
    if (!el) return undefined
    const rect = el.getBoundingClientRect()
    size.current = { w: rect.width || 900, h: rect.height || 600 }
    const step = simulate(graph.nodes, graph.links, size.current.w, size.current.h)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let alpha = 1
    let raf = 0
    // Settle most of the layout before the first paint; animate only the tail.
    for (let i = 0; i < 160; i += 1) { step(alpha); alpha *= 0.985 }
    if (reduce) {
      for (let i = 0; i < 300; i += 1) step(Math.max(1 - i / 300, 0.02))
      setFrame((f) => f + 1)
      return undefined
    }
    const loop = () => {
      step(alpha)
      alpha *= 0.97
      setFrame((f) => f + 1)
      if (alpha > 0.02 || drag.current) raf = requestAnimationFrame(loop)
    }
    loop()
    reheat.current = () => { alpha = Math.max(alpha, 0.3); cancelAnimationFrame(raf); loop() }
    return () => cancelAnimationFrame(raf)
  }, [graph, asList])

  const focus = hover || selected
  const near = useMemo(() => {
    if (!focus) return null
    const set = new Set([focus])
    graph.links.forEach((l) => { if (l.source === focus) set.add(l.target); if (l.target === focus) set.add(l.source) })
    return set
  }, [focus, graph])

  const toLocal = (event) => {
    const rect = svg.current.getBoundingClientRect()
    return { x: (event.clientX - rect.left - view.x) / view.k, y: (event.clientY - rect.top - view.y) / view.k }
  }

  const onNodeDown = (event, node) => {
    event.stopPropagation()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { node, moved: false }
    node.fixed = true
    reheat.current?.()
  }
  const onMove = (event) => {
    if (drag.current?.node) {
      const p = toLocal(event)
      drag.current.node.x = p.x
      drag.current.node.y = p.y
      drag.current.moved = true
      setFrame((f) => f + 1)
    } else if (drag.current?.pan) {
      const { sx, sy, vx, vy } = drag.current.pan
      setView((v) => ({ ...v, x: vx + event.clientX - sx, y: vy + event.clientY - sy }))
    }
  }
  const onUp = () => {
    if (drag.current?.node) {
      const { node, moved } = drag.current
      node.fixed = false
      if (!moved) setSelected((s) => (s === node.id ? null : node.id))
    }
    drag.current = null
  }
  const onWheel = (event) => {
    const rect = svg.current.getBoundingClientRect()
    const mx = event.clientX - rect.left
    const my = event.clientY - rect.top
    setView((v) => {
      const k = Math.min(3, Math.max(0.4, v.k * (event.deltaY < 0 ? 1.1 : 0.9)))
      return { k, x: mx - ((mx - v.x) / v.k) * k, y: my - ((my - v.y) / v.k) * k }
    })
  }
  useEffect(() => {
    const el = svg.current
    if (!el) return undefined
    const prevent = (e) => e.preventDefault()
    el.addEventListener('wheel', prevent, { passive: false })
    return () => el.removeEventListener('wheel', prevent)
  }, [asList])

  const sel = selected ? graph.byId.get(selected) : null
  const chatCount = graph.nodes.filter((n) => n.kind === 'chat').length

  if (loaded && status === 'online' && documents.length === 0) {
    return (
      <div className="view view-center">
        <div className="empty">
          <h1>Give your knowledge a place to grow.</h1>
          <p>The graph links collections, documents and the conversations that cited them. Add a document to see the first connections.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="view graph-view">
      <header className="view-head">
        <div>
          <h1>Knowledge graph</h1>
          <p>
            Collections hold documents; a line to a conversation means one of its answers cited that document.
            {loading ? ' Reading conversations…' : ` ${chatCount} of the ${scanned === total ? '' : 'latest '}${plural(scanned, 'conversation')} cited a document.`}
          </p>
        </div>
        <div className="graph-controls">
          <label className="check">
            <input type="checkbox" checked={withChats} onChange={(e) => setWithChats(e.target.checked)} />
            Show conversations
          </label>
          <div className="segmented" role="group" aria-label="Display">
            <button aria-pressed={!asList} onClick={() => setAsList(false)}>Map</button>
            <button aria-pressed={asList} onClick={() => setAsList(true)}>List</button>
          </div>
        </div>
      </header>

      {asList ? (
        <div className="graph-list">
          {sources.map((s) => (
            <section key={s.id}>
              <h2>{s.name}</h2>
              <ul>
                {documents.filter((d) => d.source_id === s.id).map((d) => {
                  const chats = [...new Map(citations.filter((c) => c.source.document_id === d.id).map((c) => [c.chat.id, c.chat])).values()]
                  return (
                    <li key={d.id}>
                      <Link to={`/documents/${d.id}`}>{stem(d.name)}</Link>
                      <span>{chats.length ? <>cited in {chats.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link to={`/chat/${c.id}`}>{c.title}</Link></span>)}</> : 'not cited yet'}</span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="graph-stage">
          <svg
            ref={svg}
            className="graph-svg"
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onUp}
            onPointerDown={(e) => { drag.current = { pan: { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y } }; setSelected(null) }}
            onWheel={onWheel}
            role="img"
            aria-label={`Graph of ${plural(sources.length, 'collection')}, ${plural(documents.length, 'document')} and ${plural(chatCount, 'conversation')}. Use the List view for a text version.`}
          >
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {graph.links.map((l) => {
                const a = graph.byId.get(l.source)
                const b = graph.byId.get(l.target)
                if (a.x == null || b.x == null) return null
                const lit = !near || (near.has(l.source) && near.has(l.target))
                return (
                  <line
                    key={`${l.source}-${l.target}`}
                    x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                    className={`edge edge-${l.kind}`}
                    strokeWidth={l.kind === 'cited' ? 0.8 + Math.min(l.weight, 6) * 0.4 : 1}
                    opacity={lit ? (l.kind === 'cited' ? 0.55 : 0.35) : 0.05}
                  />
                )
              })}
              {graph.nodes.map((n) => {
                if (n.x == null) return null
                const lit = !near || near.has(n.id)
                return (
                  <g
                    key={n.id}
                    className={`node node-${n.kind} ${selected === n.id ? 'is-selected' : ''}`}
                    transform={`translate(${n.x} ${n.y})`}
                    opacity={lit ? 1 : 0.18}
                    onPointerDown={(e) => onNodeDown(e, n)}
                    onPointerEnter={() => setHover(n.id)}
                    onPointerLeave={() => setHover(null)}
                    tabIndex={0}
                    role="button"
                    aria-label={`${n.kind}: ${n.label}`}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(n.id) } }}
                    onFocus={() => setHover(n.id)}
                    onBlur={() => setHover(null)}
                  >
                    {n.kind === 'chat'
                      ? <rect x={-n.r} y={-n.r} width={n.r * 2} height={n.r * 2} transform="rotate(45)" fill="var(--bg)" stroke={n.hue} strokeWidth="1.2" />
                      : <circle r={n.r} fill={n.kind === 'collection' ? 'var(--bg)' : n.hue} stroke={n.hue} strokeWidth={n.kind === 'collection' ? 2 : 0} fillOpacity={n.kind === 'document' ? (n.ref.status === 'ready' ? 0.9 : 0.35) : 1} />}
                    {(n.kind !== 'chat' || focus === n.id) && (
                      <text y={n.r + 14} textAnchor="middle" className={`node-label node-label-${n.kind}`}>{n.label.length > 28 ? `${n.label.slice(0, 27)}…` : n.label}</text>
                    )}
                  </g>
                )
              })}
            </g>
          </svg>
          <div className="graph-legend" aria-hidden="true">
            <span><i className="lg-col" />Collection</span>
            <span><i className="lg-doc" />Document, sized by passages</span>
            {withChats && <span><i className="lg-chat" />Conversation</span>}
          </div>
          {sel && (
            <aside className="graph-card">
              <span className="graph-kind">{sel.kind === 'chat' ? 'Conversation' : sel.kind === 'collection' ? 'Collection' : 'Document'}</span>
              <strong>{sel.label}</strong>
              {sel.kind === 'collection' && <p>{plural(sel.ref.records, 'document')}, {plural(sel.ref.chunks, 'passage')}. {sel.ref.connected ? 'Connected.' : 'Disconnected.'}</p>}
              {sel.kind === 'document' && <p>{plural(sel.ref.chunks || 0, 'passage')}, cited in {plural(graph.links.filter((l) => l.target === sel.id && l.kind === 'cited').length, 'conversation')}.</p>}
              {sel.kind === 'chat' && <p>Cited {plural(graph.links.filter((l) => l.source === sel.id).length, 'document')}.</p>}
              <Link className="btn btn-ghost btn-sm" to={sel.kind === 'chat' ? `/chat/${sel.ref.id}` : sel.kind === 'document' ? `/documents/${sel.ref.id}` : '/collections'}>Open</Link>
            </aside>
          )}
        </div>
      )}
    </div>
  )
}
