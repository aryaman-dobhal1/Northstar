import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, Command, FileText, House, Library, MessageSquare, MoreHorizontal, PanelLeftClose, PanelLeftOpen,
  Pencil, Pin, PinOff, Plus, Search, Settings, Trash2, Waypoints, X,
} from 'lucide-react'
import { Link, navigate, usePath } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { api } from '../lib/api'
import { ago } from '../lib/format'
import { Confirm, Rename } from './Dialog'
import { useUI } from './ui'

const ITEMS = [
  { id: 'home', to: '/space', label: 'Knowledge home', icon: House },
  { id: 'chat', to: '/chat', label: 'Chat', icon: MessageSquare },
  { id: 'collections', to: '/collections', label: 'Collections', icon: Library },
  { id: 'documents', to: '/documents', label: 'Documents', icon: FileText },
  { id: 'graph', to: '/graph', label: 'Knowledge graph', icon: Waypoints },
  { id: 'activity', to: '/activity', label: 'Activity', icon: Activity },
]

export function useChatActions() {
  const { setChats, refreshChats, toast, forget, pins, togglePin } = useWorkspace()
  const path = usePath()
  return {
    pins,
    togglePin,
    rename: async (chat, title) => {
      try {
        await api.renameChat(chat.id, title)
        setChats((all) => all.map((c) => (c.id === chat.id ? { ...c, title } : c)))
        toast('Conversation renamed.', 'success')
      } catch (error) {
        toast(error.message, 'error')
        throw error
      }
    },
    remove: async (chat) => {
      try {
        await api.deleteChat(chat.id)
        forget(chat.id)
        setChats((all) => all.filter((c) => c.id !== chat.id))
        if (pins.includes(chat.id)) togglePin(chat.id)
        if (path === `/chat/${chat.id}`) navigate('/chat', { replace: true })
        toast('Conversation deleted.', 'success')
      } catch (error) {
        toast(error.message, 'error')
        refreshChats().catch(() => {})
        throw error
      }
    },
  }
}

function ChatRow({ chat, active, pinned, onMenu }) {
  return (
    <li className={`chat-row ${active ? 'is-active' : ''}`}>
      <Link to={`/chat/${chat.id}`} aria-current={active ? 'page' : undefined} title={chat.title}>
        {pinned && <Pin size={12} className="chat-pin" aria-label="Pinned" />}
        <span className="chat-title">{chat.title}</span>
        <span className="chat-when">{ago(chat.created_at).replace(' ago', '')}</span>
      </Link>
      <button className="icon-btn chat-more" aria-label={`Actions for ${chat.title}`} onClick={(e) => onMenu(chat, e.currentTarget)}>
        <MoreHorizontal size={15} />
      </button>
    </li>
  )
}

export function ChatMenu({ chat, anchor, onClose }) {
  const { pins, togglePin, rename, remove } = useChatActions()
  const [mode, setMode] = useState(null)
  const ref = useRef(null)
  const rect = anchor?.getBoundingClientRect()
  useEffect(() => {
    if (mode) return undefined
    const off = (e) => { if (!ref.current?.contains(e.target) && e.target !== anchor) onClose() }
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', esc)
    ref.current?.querySelector('button')?.focus()
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc) }
  }, [mode, anchor, onClose])
  const pinned = pins.includes(chat.id)
  if (mode === 'rename') return <Rename title="Rename conversation" label="Name" initial={chat.title} onSave={(t) => rename(chat, t)} onClose={onClose} />
  if (mode === 'delete') return <Confirm title="Delete this conversation?" body={`“${chat.title}” and its answers will be removed from the server. This can’t be undone.`} action="Delete conversation" onConfirm={() => remove(chat)} onClose={onClose} />
  return (
    <div ref={ref} className="menu" role="menu" style={rect ? { top: Math.min(rect.bottom + 4, window.innerHeight - 150), left: Math.min(rect.left, window.innerWidth - 200) } : undefined}>
      <button role="menuitem" onClick={() => { togglePin(chat.id); onClose() }}>{pinned ? <PinOff size={15} /> : <Pin size={15} />}{pinned ? 'Unpin' : 'Pin to top'}</button>
      <button role="menuitem" onClick={() => setMode('rename')}><Pencil size={15} />Rename</button>
      <button role="menuitem" className="is-danger" onClick={() => setMode('delete')}><Trash2 size={15} />Delete</button>
    </div>
  )
}

export default function Nav({ view, collapsed, setCollapsed, drawer, closeDrawer }) {
  const { chats, pins, status, totals } = useWorkspace()
  const path = usePath()
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState(null)
  const { openPalette } = useUI()

  const { pinned, recent } = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? chats.filter((c) => c.title.toLowerCase().includes(q)) : chats
    return {
      pinned: pins.map((id) => list.find((c) => c.id === id)).filter(Boolean),
      recent: list.filter((c) => !pins.includes(c.id)),
    }
  }, [chats, pins, query])

  const activeChat = path.startsWith('/chat/') ? Number(path.split('/')[2]) : null

  return (
    <>
      <div className={`nav-scrim ${drawer ? 'is-open' : ''}`} onClick={closeDrawer} aria-hidden="true" />
      <aside className={`nav ${drawer ? 'is-open' : ''}`} aria-label="Workspace">
        <div className="nav-head">
          <Link to="/" className="brand" aria-label="Northstar, back to the universe">
            <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M16 2 L18.2 13.8 L30 16 L18.2 18.2 L16 30 L13.8 18.2 L2 16 L13.8 13.8 Z" fill="currentColor" /></svg>
            <span className="nav-text">Northstar</span>
          </Link>
          <button className="icon-btn nav-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button className="icon-btn nav-close" onClick={closeDrawer} aria-label="Close navigation"><X size={18} /></button>
        </div>

        <Link to="/chat" className="nav-new" aria-label="New chat">
          <Plus size={16} /><span className="nav-text">New chat</span>
        </Link>

        <nav className="nav-items">
          {ITEMS.map((item) => {
            const Icon = item.icon
            const active = view === item.id && !(item.id === 'chat' && activeChat)
            return (
              <Link key={item.id} to={item.to} className={`nav-item ${view === item.id ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined} title={collapsed ? item.label : undefined}>
                <Icon size={17} />
                <span className="nav-text">{item.label}</span>
                {item.id === 'documents' && totals.ingesting > 0 && <span className="nav-badge num" title={`${totals.ingesting} indexing`}>{totals.ingesting}</span>}
              </Link>
            )
          })}
        </nav>

        <div className="nav-chats">
          <div className="nav-search">
            <Search size={14} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
          </div>
          {pinned.length > 0 && (
            <>
              <h3 className="nav-group">Pinned</h3>
              <ul>{pinned.map((c) => <ChatRow key={c.id} chat={c} pinned active={c.id === activeChat} onMenu={(chat, anchor) => setMenu({ chat, anchor })} />)}</ul>
            </>
          )}
          <h3 className="nav-group">{query ? 'Matches' : 'Recent'}</h3>
          {recent.length ? (
            <ul>{recent.map((c) => <ChatRow key={c.id} chat={c} active={c.id === activeChat} onMenu={(chat, anchor) => setMenu({ chat, anchor })} />)}</ul>
          ) : (
            <p className="nav-empty">{query ? 'No conversation matches that.' : status === 'offline' ? 'Unavailable while the server is offline.' : 'Conversations you start appear here.'}</p>
          )}
        </div>

        <div className="nav-foot">
          <Link to="/settings" className={`nav-item ${view === 'settings' ? 'is-active' : ''}`} title={collapsed ? 'Settings' : undefined}>
            <Settings size={17} /><span className="nav-text">Settings</span>
          </Link>
          <button className="nav-k" onClick={openPalette} title="Search and commands">
            <Command size={13} /><span className="nav-text">K</span>
          </button>
          <span className={`status-dot is-${status}`} title={`Server ${status}`} aria-label={`Server ${status}`} />
        </div>
      </aside>
      {menu && <ChatMenu chat={menu.chat} anchor={menu.anchor} onClose={() => setMenu(null)} />}
    </>
  )
}
