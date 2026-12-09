import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

export function Dialog({ title, onClose, children, width = 460, labelledBy }) {
  const panel = useRef(null)
  useEffect(() => {
    const previous = document.activeElement
    const first = panel.current?.querySelector('input, textarea, select, button:not(.dialog-x)')
    first?.focus()
    const onKey = (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose() }
      if (event.key === 'Tab' && panel.current) {
        const items = panel.current.querySelectorAll('button, input, textarea, select, a[href]')
        const list = Array.from(items).filter((n) => !n.disabled)
        if (!list.length) return
        const [a, b] = [list[0], list[list.length - 1]]
        if (event.shiftKey && document.activeElement === a) { event.preventDefault(); b.focus() }
        else if (!event.shiftKey && document.activeElement === b) { event.preventDefault(); a.focus() }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      previous?.focus?.()
    }
  }, [onClose])
  const id = labelledBy || `dlg-${title.replace(/\W+/g, '-')}`
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={panel} className="dialog" role="dialog" aria-modal="true" aria-labelledby={id} style={{ maxWidth: width }}>
        <div className="dialog-head">
          <h2 id={id}>{title}</h2>
          <button className="icon-btn dialog-x" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Confirm({ title, body, action, tone = 'danger', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      <p className="dialog-body">{body}</p>
      <div className="dialog-actions">
        <button className="btn btn-quiet" onClick={onClose} disabled={busy}>Cancel</button>
        <button
          className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try { await onConfirm() ; onClose() } catch { setBusy(false) }
          }}
        >
          {action}
        </button>
      </div>
    </Dialog>
  )
}

export function Rename({ title, label, initial, onSave, onClose }) {
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    if (!value.trim()) return
    setBusy(true)
    try { await onSave(value.trim()); onClose() } catch { setBusy(false) }
  }
  return (
    <Dialog title={title} onClose={() => !busy && onClose()}>
      <form onSubmit={submit}>
        <label className="label" htmlFor="rename-field">{label}</label>
        <input id="rename-field" className="field" value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} onFocus={(e) => e.target.select()} />
        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !value.trim()}>Save name</button>
        </div>
      </form>
    </Dialog>
  )
}
