const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

// FastAPI serialises naive UTC datetimes without a zone suffix.
export function toDate(value) {
  if (!value) return null
  const text = String(value)
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text}Z`)
}

export function ago(value) {
  const date = toDate(value)
  if (!date || Number.isNaN(date.getTime())) return ''
  const seconds = (date.getTime() - Date.now()) / 1000
  const steps = [[60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month'], [Infinity, 'year']]
  let amount = seconds
  for (const [size, unit] of steps) {
    if (Math.abs(amount) < size) return rtf.format(Math.round(amount), unit)
    amount /= size
  }
  return ''
}

export function day(value) {
  const date = toDate(value)
  if (!date) return ''
  return date.toLocaleDateString('en', { day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

export function time(value) {
  const date = toDate(value)
  if (!date) return ''
  return date.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })
}

export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

export const pct = (similarity) => `${Math.round(similarity * 100)}%`

export function stem(filename = '') {
  return filename.replace(/\.(pdf|docx)$/i, '').replace(/[_-]+/g, ' ')
}

// Display-only cleanup of extracted PDF text: collapse runs of blank lines and
// stray bullet-only lines. Words are never changed.
export function tidy(text = '') {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => !/^\s*[•·\-–]?\s*$/.test(l))
    .join('\n')
}
