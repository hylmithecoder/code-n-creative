'use client'

import { useSyncExternalStore } from 'react'
import { realtime } from '@/lib/realtime/client'

const NOBODY_ONLINE: ReadonlySet<string> = new Set()

/** Ids of users who currently have the app open, kept live over the realtime socket. */
export function usePresence(): ReadonlySet<string> {
  return useSyncExternalStore(
    (onChange) => {
      realtime.start()
      return realtime.onPresence(onChange)
    },
    () => realtime.getOnline(),
    () => NOBODY_ONLINE,
  )
}
