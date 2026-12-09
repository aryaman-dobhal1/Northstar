// Preferences that exist only in this browser. The backend has no field for
// them, so they are stored locally and labelled as such where shown.
import { useEffect, useState } from 'react'

export function useLocal(key, initial) {
  const storageKey = `northstar:${key}`
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      return raw === null ? initial : JSON.parse(raw)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value))
    } catch {
      /* storage full or blocked */
    }
  }, [storageKey, value])
  return [value, setValue]
}
