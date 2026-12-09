// Every call the interface makes to the Northstar FastAPI backend lives here.
// Shapes mirror api.py exactly; nothing is synthesised on the client.

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

// An anonymous id for this browser. A demo server uses it to keep each
// visitor's conversations and uploads private; other servers ignore it.
const VISITOR_KEY = 'northstar.visitor'
const VISITOR_PATTERN = /^[A-Za-z0-9-]{8,64}$/
let sessionVisitor = null

function newVisitorId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

export function visitorId() {
  try {
    let id = localStorage.getItem(VISITOR_KEY)
    if (!id || !VISITOR_PATTERN.test(id)) {
      id = newVisitorId()
      localStorage.setItem(VISITOR_KEY, id)
    }
    return id
  } catch {
    sessionVisitor ??= newVisitorId()
    return sessionVisitor
  }
}

async function request(path, { method = 'GET', body, signal, form } = {}) {
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      signal,
      headers: { 'X-Visitor-Id': visitorId(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: form || (body ? JSON.stringify(body) : undefined),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError(`Can't reach the knowledge server at ${API_BASE}. Check that it is running.`, 0)
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join(', ') : data.detail
    throw new ApiError(detail || `The server answered with status ${response.status}.`, response.status)
  }
  return data
}

// What /config reports when the server predates it: a private workspace.
export const DEFAULT_CONFIG = { demo: false, collections_editable: true }

export const api = {
  ping: (signal) => request('/', { signal }),
  config: () => request('/config').catch((error) => (error.status === 404 ? DEFAULT_CONFIG : Promise.reject(error))),

  sources: () => request('/sources'),
  connectSource: (id, connected) => request(`/sources/${id}/${connected ? 'connect' : 'disconnect'}`, { method: 'POST' }),
  createSource: ({ name, slug, description }) => request('/sources', { method: 'POST', body: { name, slug, description: description || null } }),

  chats: () => request('/chats'),
  messages: (chatId, signal) => request(`/chats/${chatId}/messages`, { signal }),
  renameChat: (chatId, title) => request(`/chats/${chatId}`, { method: 'PATCH', body: { title } }),
  deleteChat: (chatId) => request(`/chats/${chatId}`, { method: 'DELETE' }),

  // POST /chat answers in one response (no token stream). The signal lets the
  // reader stop waiting; the server still finishes and stores the answer.
  ask: ({ message, chatId, sourceIds, topK }, signal) =>
    request('/chat', { method: 'POST', signal, body: { message, chat_id: chatId ?? null, source_ids: sourceIds?.length ? sourceIds : null, top_k: topK } }),
  regenerate: (chatId, signal) => request(`/chats/${chatId}/regenerate`, { method: 'POST', signal }),

  documents: () => request('/documents'),
  versions: (documentId) => request(`/documents/${documentId}/versions`),
  job: (jobId) => request(`/ingestion-jobs/${jobId}`),
  retry: (documentId) => request(`/documents/${documentId}/retry`, { method: 'POST' }),
  deleteDocument: (filename) => request(`/documents/${encodeURIComponent(filename)}`, { method: 'DELETE' }),
  upload: (file, sourceId) => {
    const form = new FormData()
    form.append('file', file)
    return request(`/upload?source_id=${encodeURIComponent(sourceId)}`, { method: 'POST', form })
  },
}

export const ACCEPTED_TYPES = ['.pdf', '.docx']
export const isAccepted = (file) => ACCEPTED_TYPES.some((ext) => file.name.toLowerCase().endsWith(ext))

// Backend constants from api.py, shown so readers can interpret the numbers.
export const PIPELINE = {
  embedding: 'all-MiniLM-L6-v2',
  dimensions: 384,
  threshold: 0.35,
  chunkSize: 800,
  chunkOverlap: 150,
  refusal: 'The information is not available in the connected knowledge sources.',
}
