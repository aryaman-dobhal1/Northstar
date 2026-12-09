// Ingestion progress exactly as the backend reports it: a job is queued,
// then works through the file one unit (PDF page or DOCX section) at a time.
import { plural } from '../lib/format'

export function stageOf(doc) {
  if (doc.status === 'error' || doc.job_status === 'failed') return 'failed'
  if (doc.job_status === 'queued') return 'queued'
  if (doc.job_status === 'running' || doc.status === 'processing') return 'running'
  return 'ready'
}

export const STAGE_LABEL = { queued: 'Queued', running: 'Indexing', ready: 'Ready', failed: 'Failed' }

export default function Progress({ doc, compact = false }) {
  const stage = stageOf(doc)
  const total = doc.total_units || 0
  const done = Math.min(doc.processed_units || 0, total)
  const unit = doc.type === 'PDF' ? 'page' : 'section'
  let text
  if (stage === 'queued') text = 'Waiting to start'
  else if (stage === 'running') text = total ? `${done} of ${plural(total, unit)} read` : 'Opening the file'
  else if (stage === 'failed') text = total ? `Stopped after ${done} of ${plural(total, unit)}` : 'Stopped before reading'
  else text = plural(doc.chunks || 0, 'passage')
  const showBar = stage === 'running' || stage === 'failed'
  return (
    <span className={`progress is-${stage} ${compact ? 'is-compact' : ''}`}>
      {showBar && total > 0 && (
        <span className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} ${unit}s`}>
          <span style={{ width: `${(done / total) * 100}%` }} />
        </span>
      )}
      <span className="progress-text num">{text}</span>
    </span>
  )
}
