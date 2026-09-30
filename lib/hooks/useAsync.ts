'use client'

import { useCallback, useEffect, useState, type DependencyList } from 'react'

interface AsyncState<T> {
  data: T | undefined
  error: string | null
  loading: boolean
}

export function errorMessage(err: unknown) {
  if (err instanceof Error) return err.message
  if (err && typeof err === 'object' && 'message' in err) return String(err.message)
  return 'Terjadi kesalahan.'
}

/** Menjalankan loader async; `reload()` memuat ulang tanpa mengosongkan data lama. */
export function useAsync<T>(loader: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<AsyncState<T>>({ data: undefined, error: null, loading: true })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let active = true
    loader().then(
      (data) => active && setState({ data, error: null, loading: false }),
      (err) => active && setState((prev) => ({ ...prev, error: errorMessage(err), loading: false }))
    )
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps are supplied by the caller
  }, [...deps, nonce])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  return { ...state, reload }
}
