'use client'

import { useEffect, useRef, type DependencyList } from 'react'
import { useAsync } from '@/lib/hooks/useAsync'
import { realtime } from '@/lib/realtime/client'
import type { LiveTable } from '@/lib/realtime/protocol'

const DEBOUNCE_MS = 150

/**
 * Like `useAsync`, but reloads whenever the server reports a change to one of
 * `tables` (or the realtime connection recovers). Bursts of changes — e.g. a
 * bulk import — collapse into a single reload.
 */
export function useLive<T>(loader: () => Promise<T>, tables: LiveTable[], deps: DependencyList) {
  const state = useAsync(loader, deps)
  const { reload } = state
  const tablesKey = tables.join(',')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const watched = new Set(tablesKey.split(','))
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(reload, DEBOUNCE_MS)
    }
    const offChange = realtime.onChange((table) => {
      if (watched.has(table)) schedule()
    })
    const offReconnect = realtime.onReconnect(schedule)
    return () => {
      offChange()
      offReconnect()
      if (timer.current) clearTimeout(timer.current)
    }
  }, [tablesKey, reload])

  return state
}
