import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, Check, Copy, MoreHorizontal, PanelRight, Pencil, RotateCcw } from 'lucide-react'
import { api, PIPELINE } from '../lib/api'
import { navigate } from '../lib/router'
import { useWorkspace } from '../lib/store'
import { ago, plural, stem, time } from '../lib/format'
import { useUI } from '../shell/ui'
import { ChatMenu } from '../shell/Nav'
import Composer from './Composer'
import Markdown from './Markdown'
import { answerMeta } from './meta'

const fresh = new Set() // answer ids that arrived during this visit, revealed once

function isRefusal(content = '') {
  return content.trim().startsWith(PIPELINE.refusal)
}

function Evidence({ message, onOpen }) {
  const groups = useMemo(() => {
    const map = new Map()
    ;(message.sources || []).forEach((s, i) => {
      const key = s.document_id
      if (!map.has(key)) map.set(key, { name: stem(s.document), items: [] })
      map.get(key).items.push(i)
    })
    return [...map.values()]
  }, [message.sources])
  if (!groups.length) return null
  return (
    <div className="evidence" aria-label="Passages this answer used">
      <span className="evidence-label">Drawn from</span>
      {groups.map((g) => (
        <span key={g.name} className="evidence-doc">
          <span className="evidence-name">{g.name}</span>
          {g.items.map((i) => (
            <button key={i} className="cite num" onClick={() => onOpen(i)} aria-label={`Open passage ${i + 1} from ${g.name}`}>{i + 1}</button>
          ))}
        </span>
      ))}
    </div>
  )
}

function Answer({ message, last, busy, question, onRegenerate }) {
  const { inspect } = useUI()
  const [copied, setCopied] = useState(false)
  const reveal = fresh.has(message.id)
  useEffect(() => () => fresh.delete(message.id), [message.id])
  const refusal = isRefusal(message.content)
  const withMeta = { ...message, meta: answerMeta.get(message.id) }
  return (
    <article className={`answer ${reveal ? 'is-fresh' : ''} ${refusal ? 'is-refusal' : ''}`} aria-label="Answer">
      {refusal && <p className="refusal-tag">Not found in your documents</p>}
      <Markdown>{message.content}</Markdown>
      <Evidence message={message} onOpen={(i) => inspect(withMeta, i, question)} />
      <div className="answer-actions">
        <button
          className="btn btn-quiet btn-sm"
          onClick={async () => {
            try { await navigator.clipboard.writeText(message.content) } catch { /* blocked */ }
            setCopied(true)
            setTimeout(() => setCopied(false), 1400)
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}
        </button>
        {last && (
          <button className="btn btn-quiet btn-sm" onClick={onRegenerate} disabled={busy}>
            <RotateCcw size={14} />Regenerate
          </button>
        )}
        <button className="btn btn-quiet btn-sm" onClick={() => inspect(withMeta, -1, question)}>
          <PanelRight size={14} />{message.sources?.length ? `Evidence (${message.sources.length})` : 'Evidence'}
        </button>
        <span className="answer-time" title={message.created_at ? new Date(message.created_at).toString() : ''}>{time(message.created_at)}</span>
      </div>
    </article>
  )
}

function Pending({ started, regenerating }) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 200)
    return () => clearInterval(t)
  }, [])
  const s = Math.max(0, (now - started) / 1000)
  return (
    <div className="pending" role="status" aria-live="polite">
      <span className="pending-orbit" aria-hidden="true"><span /></span>
      <span>{regenerating ? 'Writing a new answer' : 'Finding passages and writing the answer'}</span>
      <span className="pending-time num">{s.toFixed(1)} s</span>
    </div>
  )
}

function Welcome({ onPick }) {
  const { documents, status, loaded } = useWorkspace()
  const { openUpload } = useUI()
  const ready = documents.filter((d) => d.status === 'ready')
  if (loaded && status === 'online' && ready.length === 0) {
    return (
      <div className="welcome">
        <h1>Give your knowledge a place to grow.</h1>
        <p>There are no indexed documents yet, so there is nothing to answer from. Add a PDF or Word file and it will be searchable as soon as indexing finishes.</p>
        <button className="btn btn-primary" onClick={() => openUpload()}>Add documents</button>
      </div>
    )
  }
  const picks = [
    ...ready.slice(0, 2).map((d) => `Summarise the key points of ${stem(d.name)}`),
    ready.length > 1 ? 'Where do my documents disagree with each other?' : null,
    'What topics do my documents cover?',
  ].filter(Boolean)
  return (
    <div className="welcome">
      <h1>Every great question starts somewhere.</h1>
      <p>Ask about anything in your documents. Each answer lists the passages it came from, with how closely each one matched.</p>
      <ul className="suggestions">
        {picks.map((p) => <li key={p}><button onClick={() => onPick(p)}>{p}</button></li>)}
      </ul>
    </div>
  )
}

export default function Chat({ chatId }) {
  const { chats, sources, scope, topK, getMessages, refreshChats, toast, status } = useWorkspace()
  const { inspect, inspectorOpen, setInspectorOpen, evidence } = useUI()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(!!chatId)
  const [pending, setPending] = useState(null) // { started, regenerating }
  const [notice, setNotice] = useState(null)
  const [menu, setMenu] = useState(null)
  const [atBottom, setAtBottom] = useState(true)
  const controller = useRef(null)
  const scroller = useRef(null)
  const composer = useRef(null)

  const chat = chats.find((c) => c.id === chatId)

  useEffect(() => {
    document.title = chat ? `${chat.title} · Northstar` : 'New chat · Northstar'
  }, [chat])

  useEffect(() => {
    if (!chatId) return undefined
    const ac = new AbortController()
    setLoading(true)
    getMessages(chatId, { signal: ac.signal })
      .then((list) => setMessages(list))
      .catch((error) => {
        if (error.name === 'AbortError') return
        if (error.status === 404) {
          toast('That conversation no longer exists.', 'error')
          navigate('/chat', { replace: true })
        } else toast(error.message, 'error')
      })
      .finally(() => setLoading(false))
    return () => ac.abort()
  }, [chatId, getMessages, toast])

  // Keep the inspector pointed at the newest answer of this chat.
  const lastAnswer = [...messages].reverse().find((m) => m.role === 'assistant')
  useEffect(() => {
    if (inspectorOpen && lastAnswer && evidence?.message?.id !== lastAnswer.id && !messages.some((m) => m.id === evidence?.message?.id)) {
      inspect({ ...lastAnswer, meta: answerMeta.get(lastAnswer.id) }, -1)
    }
  }, [lastAnswer, inspectorOpen, evidence, messages, inspect])

  const scrollDown = useCallback((smooth = true) => {
    const el = scroller.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  useEffect(() => { if (atBottom) scrollDown(false) }, [messages, pending, atBottom, scrollDown])

  const onScroll = () => {
    const el = scroller.current
    if (el) setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
  }

  const settle = async (id, meta) => {
    const list = await getMessages(id, { fresh: true })
    const answer = [...list].reverse().find((m) => m.role === 'assistant')
    if (answer) {
      answerMeta.set(answer.id, meta)
      fresh.add(answer.id)
    }
    return list
  }

  const scopeIds = scope.filter((id) => sources.find((s) => s.id === id)?.connected)
  const scopeNames = scopeIds.length ? scopeIds.map((id) => sources.find((s) => s.id === id).name) : null

  const ask = async (text) => {
    setNotice(null)
    const started = performance.now()
    const ac = new AbortController()
    controller.current = ac
    setMessages((all) => [...all, { id: `local-${Date.now()}`, role: 'user', content: text, created_at: new Date().toISOString(), sources: [] }])
    setPending({ started })
    setAtBottom(true)
    try {
      const result = await api.ask({ message: text, chatId, sourceIds: scopeIds, topK }, ac.signal)
      const meta = { elapsed: performance.now() - started, scopeNames, topK }
      const list = await settle(result.chat_id, meta)
      refreshChats().catch(() => {})
      if (!chatId) navigate(`/chat/${result.chat_id}`, { replace: true })
      else setMessages(list)
    } catch (error) {
      if (error.name === 'AbortError') {
        setNotice({ kind: 'stopped' })
        refreshChats().catch(() => {})
      } else {
        setMessages((all) => all.filter((m) => !String(m.id).startsWith('local-')))
        composer.current?.fill(text)
        setNotice({ kind: 'error', text: error.message })
      }
    } finally {
      setPending(null)
      controller.current = null
    }
  }

  const regenerate = async () => {
    if (!chatId) return
    setNotice(null)
    const started = performance.now()
    const ac = new AbortController()
    controller.current = ac
    const lastIndex = messages.map((m) => m.role).lastIndexOf('assistant')
    setMessages((all) => all.filter((_, i) => i !== lastIndex))
    setPending({ started, regenerating: true })
    try {
      await api.regenerate(chatId, ac.signal)
      setMessages(await settle(chatId, { elapsed: performance.now() - started, topK: 6 }))
    } catch (error) {
      if (error.name === 'AbortError') setNotice({ kind: 'stopped' })
      else {
        setNotice({ kind: 'error', text: error.message })
        setMessages(await getMessages(chatId, { fresh: true }).catch(() => messages))
      }
    } finally {
      setPending(null)
      controller.current = null
    }
  }

  const recheck = async () => {
    if (!chatId) {
      await refreshChats()
      setNotice(null)
      toast('If the server finished, the conversation is now in your recent list.', 'info')
      return
    }
    setMessages(await getMessages(chatId, { fresh: true }))
    setNotice(null)
  }

  // A question handed over from Knowledge home.
  const handed = useRef(false)
  useEffect(() => {
    if (chatId || handed.current) return
    const q = sessionStorage.getItem('northstar:ask')
    if (!q) return
    handed.current = true
    sessionStorage.removeItem('northstar:ask')
    ask(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId])

  const lastUserIndex = messages.map((m) => m.role).lastIndexOf('user')
  const lastAnswerIndex = messages.map((m) => m.role).lastIndexOf('assistant')

  return (
    <div className="view chat-view">
      <header className="chat-head">
        <div className="chat-head-title">
          <h1>{chat?.title || (chatId ? '' : 'New chat')}</h1>
          {chat && <span>Started {ago(chat.created_at)}</span>}
        </div>
        <div className="chat-head-actions">
          <button className="icon-btn" aria-pressed={inspectorOpen} onClick={() => {
            if (inspectorOpen) setInspectorOpen(false)
            else inspect(lastAnswer ? { ...lastAnswer, meta: answerMeta.get(lastAnswer.id) } : null, -1)
          }} aria-label="Toggle evidence panel" title="Evidence panel"><PanelRight size={18} /></button>
          {chat && <button className="icon-btn" onClick={(e) => setMenu(e.currentTarget)} aria-label="Conversation actions"><MoreHorizontal size={18} /></button>}
        </div>
      </header>

      <div className="chat-scroll" ref={scroller} onScroll={onScroll}>
        <div className="thread">
          {loading && <div className="thread-loading" aria-busy="true"><span /><span /><span /></div>}
          {!loading && messages.length === 0 && !pending && <Welcome onPick={(p) => composer.current?.fill(p)} />}
          {messages.map((m, i) => (
            m.role === 'user' ? (
              <div key={m.id} className="question">
                <p>{m.content}</p>
                {i === lastUserIndex && !pending && (
                  <button className="question-edit" onClick={() => composer.current?.fill(m.content)} title="Put this question back in the composer to change it and ask again">
                    <Pencil size={13} />Edit and ask again
                  </button>
                )}
              </div>
            ) : (
              <Answer
                key={m.id}
                message={m}
                last={i === lastAnswerIndex}
                busy={!!pending}
                question={messages[i - 1]?.role === 'user' ? messages[i - 1].content : undefined}
                onRegenerate={regenerate}
              />
            )
          ))}
          {pending && <Pending started={pending.started} regenerating={pending.regenerating} />}
          {notice?.kind === 'stopped' && (
            <div className="notice">
              <p>You stopped waiting. The server keeps going and saves the answer to this conversation when it’s done.</p>
              <button className="btn btn-ghost btn-sm" onClick={recheck}>Check for the answer</button>
            </div>
          )}
          {notice?.kind === 'error' && (
            <div className="notice is-error" role="alert">
              <p>{notice.text} Your question is back in the box below.</p>
            </div>
          )}
        </div>
      </div>

      {!atBottom && messages.length > 2 && (
        <button className="jump" onClick={() => scrollDown()} aria-label="Jump to the latest message"><ArrowDown size={16} /></button>
      )}

      <div className="chat-foot">
        <Composer
          ref={composer}
          busy={!!pending}
          onSend={ask}
          onStop={() => controller.current?.abort()}
          placeholder={status === 'offline' ? 'The server is offline' : messages.length ? 'Ask a follow-up' : 'Ask your documents anything'}
        />
        <p className="chat-legal">Answers come only from your documents and can still be wrong. {plural(sources.filter((s) => s.connected).length, 'collection')} connected.</p>
      </div>

      {menu && chat && <ChatMenu chat={chat} anchor={menu} onClose={() => setMenu(null)} />}
    </div>
  )
}
