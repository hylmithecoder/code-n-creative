const MAX_ATTEMPTS = 20

function isAddrInUse(err: unknown) {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'EADDRINUSE'
}

/**
 * Calls `listen(port)` on the preferred port, moving to the next one while the
 * port is taken. With STRICT_PORT=1 the preferred port is required (useful when
 * a reverse proxy expects a fixed port).
 */
export function listenWithFallback<T>(preferred: number, listen: (port: number) => T): T {
  const strict = process.env.STRICT_PORT === '1'
  const attempts = strict ? 1 : MAX_ATTEMPTS

  for (let port = preferred; port < preferred + attempts; port++) {
    try {
      const result = listen(port)
      if (port !== preferred) {
        console.warn(
          `[server] Port ${preferred} sedang dipakai; memakai port ${port}. ` +
            'Sesuaikan reverse proxy, atau set STRICT_PORT=1 agar gagal saja.'
        )
      }
      return result
    } catch (err) {
      if (!isAddrInUse(err)) throw err
      if (strict) throw new Error(`Port ${preferred} sedang dipakai (STRICT_PORT=1).`)
    }
  }
  throw new Error(`Tidak ada port kosong antara ${preferred} dan ${preferred + attempts - 1}.`)
}

/** First free TCP port at or after `start` on localhost. */
export function findFreePort(start: number) {
  return listenWithFallback(start, (port) => {
    const probe = Bun.listen({ hostname: '127.0.0.1', port, socket: { data() {} } })
    probe.stop(true)
    return port
  })
}
