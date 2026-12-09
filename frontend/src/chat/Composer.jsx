import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ArrowUp, Check, ChevronDown, Paperclip, Square } from 'lucide-react'
import { useWorkspace } from '../lib/store'
import { useUI } from '../shell/ui'

function ScopePicker({ onClose }) {
  const { sources, scope, setScope, topK, setTopK } = useWorkspace()
  const ref = useRef(null)
  useEffect(() => {
    const off = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest('.scope-btn')) onClose() }
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', off)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc) }
  }, [onClose])
  const toggle = (id) => setScope(scope.includes(id) ? scope.filter((x) => x !== id) : [...scope, id])
  return (
    <div ref={ref} className="scope-pop" role="group" aria-label="What to search">
      <p className="scope-title">Search in</p>
      <button className={`scope-opt ${scope.length === 0 ? 'is-on' : ''}`} onClick={() => setScope([])}>
        <span className="scope-check">{scope.length === 0 && <Check size={12} />}</span>
        <span><strong>Every connected collection</strong></span>
      </button>
      {sources.map((s) => (
        <button key={s.id} className={`scope-opt ${scope.includes(s.id) ? 'is-on' : ''}`} onClick={() => toggle(s.id)} disabled={!s.connected}>
          <span className="scope-check">{scope.includes(s.id) && <Check size={12} />}</span>
          <span><strong>{s.name}</strong><small>{s.connected ? `${s.records} documents, ${s.chunks} passages` : 'Disconnected, so never searched'}</small></span>
        </button>
      ))}
      <label className="scope-k">
        <span>Passages to consider</span>
        <input type="range" min={1} max={20} value={topK} onChange={(e) => setTopK(Number(e.target.value))} aria-valuetext={`${topK} passages`} />
        <output className="num">{topK}</output>
      </label>
      <p className="scope-note">Only passages scoring 0.35 or higher are kept, so an answer can cite fewer than this.</p>
    </div>
  )
}

const Composer = forwardRef(function Composer({ busy, onSend, onStop, placeholder }, ref) {
  const { sources, scope } = useWorkspace()
  const { openUpload } = useUI()
  const [text, setText] = useState('')
  const [picker, setPicker] = useState(false)
  const [over, setOver] = useState(false)
  const area = useRef(null)

  useImperativeHandle(ref, () => ({
    fill: (value) => {
      setText(value)
      requestAnimationFrame(() => {
        area.current?.focus()
        area.current?.setSelectionRange(value.length, value.length)
      })
    },
    focus: () => area.current?.focus(),
  }))

  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`
  }, [text])

  const submit = () => {
    const value = text.trim()
    if (!value || busy) return
    onSend(value)
    setText('')
  }

  const live = sources.filter((s) => s.connected)
  const chosen = scope.map((id) => sources.find((s) => s.id === id)).filter((s) => s?.connected)
  const label = scope.length === 0 ? `All collections (${live.length})` : chosen.length === 1 ? chosen[0].name : `${chosen.length} collections`

  return (
    <div className="composer-wrap">
      {picker && <ScopePicker onClose={() => setPicker(false)} />}
      <div
        className={`composer ${over ? 'is-over' : ''}`}
        onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setOver(true) } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          e.stopPropagation()
          setOver(false)
          openUpload(Array.from(e.dataTransfer.files))
        }}
      >
        <label htmlFor="composer-input" className="sr-only">Ask a question</label>
        <textarea
          id="composer-input"
          ref={area}
          rows={1}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <div className="composer-bar">
          <button className="icon-btn" onClick={() => openUpload()} aria-label="Add documents to a collection" title="Add documents to a collection">
            <Paperclip size={17} />
          </button>
          <button className={`scope-btn ${scope.length ? 'is-scoped' : ''}`} onClick={() => setPicker(!picker)} aria-expanded={picker}>
            {label}<ChevronDown size={13} />
          </button>
          <span className="composer-hint">Shift + Enter for a new line</span>
          {busy ? (
            <button className="send is-stop" onClick={onStop} aria-label="Stop waiting for this answer" title="Stop waiting">
              <Square size={13} fill="currentColor" />
            </button>
          ) : (
            <button className="send" onClick={submit} disabled={!text.trim()} aria-label="Send question">
              <ArrowUp size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
})

export default Composer
