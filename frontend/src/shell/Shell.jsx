import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { UI } from './ui'
import { Menu, Search } from 'lucide-react'
import { match } from '../lib/router'
import { useLocal } from '../lib/local'
import { useWorkspace } from '../lib/store'
import Nav from './Nav'
import Toasts from './Toasts'
import Inspector from './Inspector'
import Palette from './Palette'
import Upload from './Upload'
import '../styles/app.css'

const Home = lazy(() => import('../views/Home'))
const Chat = lazy(() => import('../chat/Chat'))
const Collections = lazy(() => import('../views/Collections'))
const Documents = lazy(() => import('../views/Documents'))
const DocumentView = lazy(() => import('../views/DocumentView'))
const Graph = lazy(() => import('../views/Graph'))
const Activity = lazy(() => import('../views/Activity'))
const Settings = lazy(() => import('../views/Settings'))

function route(path) {
  let p
  if (path === '/space') return { view: 'home', el: <Home /> }
  if (path === '/chat') return { view: 'chat', el: <Chat key="new" chatId={null} /> }
  if ((p = match('/chat/:id', path))) return { view: 'chat', el: <Chat key={p.id} chatId={Number(p.id)} /> }
  if (path === '/collections') return { view: 'collections', el: <Collections /> }
  if (path === '/documents') return { view: 'documents', el: <Documents /> }
  if ((p = match('/documents/:id', path))) return { view: 'documents', el: <DocumentView key={p.id} id={Number(p.id)} /> }
  if (path === '/graph') return { view: 'graph', el: <Graph /> }
  if (path === '/activity') return { view: 'activity', el: <Activity /> }
  if (path === '/settings') return { view: 'settings', el: <Settings /> }
  return { view: null, el: <NotFound /> }
}

function NotFound() {
  return (
    <div className="view view-center">
      <div className="empty">
        <h1>There’s nothing at this address.</h1>
        <p>The page may have moved, or the link was mistyped.</p>
        <a className="btn btn-primary" href="/space">Go to Knowledge home</a>
      </div>
    </div>
  )
}

export default function Shell({ path }) {
  const { status } = useWorkspace()
  const [collapsed, setCollapsed] = useLocal('navCollapsed', false)
  const [drawer, setDrawer] = useState(false)
  const [inspectorWidth, setInspectorWidth] = useLocal('inspectorWidth', 380)
  const [evidence, setEvidence] = useState(null) // { message, focus, question }
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [palette, setPalette] = useState(false)
  const [upload, setUpload] = useState(null) // { files, source }
  const [dragging, setDragging] = useState(false)

  const { view, el } = route(path)

  useEffect(() => setDrawer(false), [path])

  const inspect = useCallback((message, focus = 0, question) => {
    setEvidence({ message, focus, question })
    setInspectorOpen(true)
  }, [])

  // Global shortcuts
  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPalette((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Drop files anywhere in the workspace to add them.
  useEffect(() => {
    let depth = 0
    const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files')
    const enter = (e) => { if (!hasFiles(e)) return; depth += 1; setDragging(true) }
    const leave = (e) => { if (!hasFiles(e)) return; depth = Math.max(depth - 1, 0); if (!depth) setDragging(false) }
    const over = (e) => { if (hasFiles(e)) e.preventDefault() }
    const drop = (e) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      if (e.target.closest?.('.dropzone, .composer')) return
      setUpload({ files: Array.from(e.dataTransfer.files) })
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [])

  const ui = useMemo(() => ({
    view, inspect, evidence, inspectorOpen, setInspectorOpen,
    openPalette: () => setPalette(true),
    openUpload: (files = [], source) => setUpload({ files, source }),
    openDrawer: () => setDrawer(true),
  }), [view, inspect, evidence, inspectorOpen])

  const showInspector = inspectorOpen && view === 'chat'

  return (
    <UI.Provider value={ui}>
      <a className="skip" href="#main">Skip to content</a>
      <div className={`shell ${collapsed ? 'is-collapsed' : ''} ${showInspector ? 'has-inspector' : ''}`} style={{ '--inspector': `${inspectorWidth}px` }}>
        <Nav view={view} collapsed={collapsed} setCollapsed={setCollapsed} drawer={drawer} closeDrawer={() => setDrawer(false)} />
        <main id="main" className="stage" tabIndex={-1}>
          {status === 'offline' && <Offline />}
          {status === 'waking' && <Waking />}
          <div className="mobile-bar">
            <button className="icon-btn" onClick={() => setDrawer(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <span className="brand-mini">Northstar</span>
            <button className="icon-btn" onClick={() => setPalette(true)} aria-label="Search and commands"><Search size={18} /></button>
          </div>
          <Suspense fallback={<div className="view view-loading" aria-busy="true" />}>{el}</Suspense>
        </main>
        {showInspector && <div className="inspector-scrim" onClick={() => setInspectorOpen(false)} aria-hidden="true" />}
        {showInspector && <Inspector width={inspectorWidth} setWidth={setInspectorWidth} onClose={() => setInspectorOpen(false)} />}
      </div>
      {dragging && (
        <div className="drop-veil" aria-hidden="true">
          <div><strong>Drop to add to your knowledge</strong><span>PDF and Word files</span></div>
        </div>
      )}
      {palette && <Palette onClose={() => setPalette(false)} />}
      {upload && <Upload initialFiles={upload.files} initialSource={upload.source} onClose={() => setUpload(null)} />}
      <Toasts />
    </UI.Provider>
  )
}

function Waking() {
  return (
    <div className="banner banner-calm" role="status">
      <span>Waking the knowledge server. It sleeps when nobody is using it, so the first visit can take up to a minute.</span>
    </div>
  )
}

function Offline() {
  const { refreshAll } = useWorkspace()
  return (
    <div className="banner" role="alert">
      <span>Can’t reach the knowledge server. Answers, documents and history will load once it’s back.</span>
      <button className="btn btn-ghost btn-sm" onClick={refreshAll}>Try again</button>
    </div>
  )
}
