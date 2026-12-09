import { useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import { Dialog } from './Dialog'
import { useWorkspace } from '../lib/store'
import { ACCEPTED_TYPES, isAccepted } from '../lib/api'

export default function Upload({ initialFiles = [], initialSource, onClose, onDone }) {
  const { sources, uploadFiles, config } = useWorkspace()
  const maxBytes = config.demo ? config.max_upload_mb * 1024 * 1024 : Infinity
  const fits = (f) => isAccepted(f) && f.size <= maxBytes
  const connected = sources.filter((s) => s.connected)
  const [files, setFiles] = useState(initialFiles)
  const [sourceId, setSourceId] = useState(initialSource ?? connected[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const input = useRef(null)

  const add = (list) => setFiles((all) => [...all, ...Array.from(list)])
  const valid = files.filter(fits)

  const submit = async () => {
    setBusy(true)
    const results = await uploadFiles(valid, Number(sourceId))
    setBusy(false)
    onDone?.(results)
    onClose()
  }

  return (
    <Dialog title="Add documents" onClose={() => !busy && onClose()} width={520}>
      {connected.length === 0 ? (
        <p className="dialog-body">Every collection is disconnected. Connect one in Collections before adding documents.</p>
      ) : (
        <>
          <label className="label" htmlFor="upload-source">Collection</label>
          <select id="upload-source" className="field" value={sourceId} onChange={(e) => setSourceId(e.target.value)} disabled={busy}>
            {connected.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button
            type="button"
            className={`dropzone ${over ? 'is-over' : ''}`}
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files) }}
            disabled={busy}
          >
            <FileUp size={22} />
            <strong>Drop files or choose them</strong>
            <span>PDF and Word (.docx). Re-adding a file with the same name creates a new version.</span>
          </button>
          {config.demo && (
            <p className="upload-limits">
              Up to {config.max_upload_mb} MB and {config.max_pages} pages a file, {config.uploads_per_day} files a day. Your uploads are visible only in this browser and are removed after {config.upload_ttl_hours} hours.
            </p>
          )}
          <input ref={input} type="file" multiple accept={ACCEPTED_TYPES.join(',')} hidden onChange={(e) => { add(e.target.files); e.target.value = '' }} />
          {files.length > 0 && (
            <ul className="upload-list">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className={fits(f) ? '' : 'is-bad'}>
                  <span>{f.name}</span>
                  <small>{!isAccepted(f) ? 'Not a PDF or DOCX' : fits(f) ? `${(f.size / 1024 / 1024).toFixed(2)} MB` : `Larger than ${config.max_upload_mb} MB`}</small>
                  <button className="btn btn-quiet btn-sm" onClick={() => setFiles((all) => all.filter((_, j) => j !== i))} disabled={busy}>Remove</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="dialog-actions">
        <button className="btn btn-quiet" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn btn-primary" onClick={submit} disabled={busy || !valid.length || !sourceId}>
          {busy ? 'Adding…' : valid.length > 1 ? `Add ${valid.length} documents` : 'Add document'}
        </button>
      </div>
    </Dialog>
  )
}
