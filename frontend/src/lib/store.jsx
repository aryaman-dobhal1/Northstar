import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_CONFIG, api, isAccepted } from './api'
import { useLocal } from './local'

const Workspace = createContext(null)
export const useWorkspace = () => useContext(Workspace)

const busy = (doc) => doc.status === 'processing' || doc.job_status === 'queued' || doc.job_status === 'running'

export function WorkspaceProvider({ children }) {
  const [status, setStatus] = useState('connecting') // connecting | waking | online | offline
  const [config, setConfig] = useState(DEFAULT_CONFIG)
  const [sources, setSources] = useState([])
  const [documents, setDocuments] = useState([])
  const [chats, setChats] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [toasts, setToasts] = useState([])
  const [pins, setPins] = useLocal('pins', [])
  const [scope, setScope] = useLocal('scope', []) // [] = every connected collection
  const [topK, setTopK] = useLocal('topK', 6)
  const [uploads, setUploads] = useState([]) // files in flight to /upload
  const cache = useRef(new Map()) // chatId -> messages

  const toast = useCallback((text, tone = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((all) => [...all, { id, text, tone }])
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), tone === 'error' ? 6500 : 3800)
  }, [])

  const refreshSources = useCallback(() => api.sources().then(setSources), [])
  const refreshDocuments = useCallback(() => api.documents().then(setDocuments), [])
  const refreshChats = useCallback(() => api.chats().then(setChats), [])

  const refreshAll = useCallback(async () => {
    // A free-tier server that has gone to sleep takes up to a minute to
    // answer its first request. Say so instead of looking stuck.
    const slow = setTimeout(() => setStatus((s) => (s === 'online' ? s : 'waking')), 4000)
    try {
      const [cfg] = await Promise.all([api.config(), refreshSources(), refreshDocuments(), refreshChats()])
      setConfig({ ...DEFAULT_CONFIG, ...cfg })
      setStatus('online')
    } catch {
      setStatus('offline')
    } finally {
      clearTimeout(slow)
      setLoaded(true)
    }
  }, [refreshSources, refreshDocuments, refreshChats])

  useEffect(() => {
    refreshAll()
  }, [refreshAll])

  // Keep trying quietly while the server is unreachable.
  useEffect(() => {
    if (status !== 'offline') return undefined
    const timer = setInterval(refreshAll, 20000)
    return () => clearInterval(timer)
  }, [status, refreshAll])

  // While anything is ingesting, follow the real job progress from /documents.
  const ingesting = documents.some(busy)
  useEffect(() => {
    if (!ingesting) return undefined
    const timer = setInterval(() => {
      refreshDocuments().catch(() => {})
      refreshSources().catch(() => {})
    }, 2000)
    return () => clearInterval(timer)
  }, [ingesting, refreshDocuments, refreshSources])

  const getMessages = useCallback(async (chatId, { fresh = false, signal } = {}) => {
    if (!fresh && cache.current.has(chatId)) return cache.current.get(chatId)
    const list = await api.messages(chatId, signal)
    cache.current.set(chatId, list)
    return list
  }, [])
  const forget = useCallback((chatId) => cache.current.delete(chatId), [])

  const uploadFiles = useCallback(async (files, sourceId) => {
    const list = Array.from(files)
    const rejected = list.filter((f) => !isAccepted(f))
    if (rejected.length) toast(`${rejected.map((f) => f.name).join(', ')}: only PDF and DOCX files can be added.`, 'error')
    const target = sourceId ?? sources.find((s) => s.connected)?.id
    if (target == null) {
      toast('Connect a collection before adding documents.', 'error')
      return []
    }
    const results = []
    for (const file of list.filter(isAccepted)) {
      const key = `${file.name}-${file.size}-${Date.now()}`
      setUploads((all) => [...all, { key, name: file.name, size: file.size }])
      try {
        const result = await api.upload(file, target)
        results.push(result)
        toast(result.status === 'ready' ? `${file.name} is already indexed in this exact version.` : `${file.name} added. Indexing has started.`, 'success')
      } catch (error) {
        toast(`${file.name}: ${error.message}`, 'error')
      } finally {
        setUploads((all) => all.filter((u) => u.key !== key))
      }
    }
    await Promise.all([refreshDocuments(), refreshSources()]).catch(() => {})
    return results
  }, [sources, toast, refreshDocuments, refreshSources])

  const togglePin = useCallback((chatId) => {
    setPins((all) => (all.includes(chatId) ? all.filter((id) => id !== chatId) : [chatId, ...all]))
  }, [setPins])

  const value = useMemo(() => ({
    status, config, loaded, sources, documents, chats, toasts, pins, scope, topK, uploads,
    setScope, setTopK, setChats, toast, togglePin, uploadFiles, getMessages, forget,
    refreshAll, refreshSources, refreshDocuments, refreshChats,
    dismissToast: (id) => setToasts((all) => all.filter((t) => t.id !== id)),
    totals: {
      documents: documents.length,
      chunks: sources.reduce((sum, s) => sum + (s.chunks || 0), 0),
      connected: sources.filter((s) => s.connected).length,
      ingesting: documents.filter(busy).length,
      failed: documents.filter((d) => d.status === 'error').length,
    },
  }), [status, config, loaded, sources, documents, chats, toasts, pins, scope, topK, uploads, setScope, setTopK, toast, togglePin, uploadFiles, getMessages, forget, refreshAll, refreshSources, refreshDocuments, refreshChats])

  return <Workspace.Provider value={value}>{children}</Workspace.Provider>
}

export { busy as isIngesting }
