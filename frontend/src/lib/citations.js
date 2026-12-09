import { useEffect, useState } from 'react'
import { useWorkspace } from './store'

export const SCAN_LIMIT = 30

// Reads the stored answers of the most recent conversations and collects every
// passage they cited. This is the only place relationships between documents
// and conversations come from: real citations the server saved.
export function useCitations() {
  const { chats, getMessages, status } = useWorkspace()
  const [state, setState] = useState({ loading: true, citations: [], scanned: 0 })

  useEffect(() => {
    if (status !== 'online') {
      setState({ loading: false, citations: [], scanned: 0 })
      return undefined
    }
    let alive = true
    const ac = new AbortController()
    const recent = chats.slice(0, SCAN_LIMIT)
    setState((s) => ({ ...s, loading: true }))
    Promise.all(recent.map((chat) => getMessages(chat.id, { signal: ac.signal }).then((messages) => ({ chat, messages })).catch(() => ({ chat, messages: [] }))))
      .then((rows) => {
        if (!alive) return
        const citations = []
        rows.forEach(({ chat, messages }) => {
          messages.forEach((message, mi) => {
            if (message.role !== 'assistant') return
            const question = messages[mi - 1]?.role === 'user' ? messages[mi - 1].content : ''
            ;(message.sources || []).forEach((source, index) => citations.push({ chat, message, question, source, index }))
          })
        })
        setState({ loading: false, citations, scanned: recent.length })
      })
    return () => {
      alive = false
      ac.abort()
    }
  }, [chats, getMessages, status])

  return { ...state, total: chats.length }
}
