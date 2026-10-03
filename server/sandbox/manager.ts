// PHP & MySQL sandbox: every participant gets an isolated VM (a locked-down container,
// or a real microVM when SANDBOX_RUNTIME is kata-runtime / runsc) on an internal Docker
// network without internet. One shared MySQL server holds a private database per user.

import { createHash, randomBytes } from 'node:crypto'
import { SANDBOX_DOCKERFILE, SANDBOX_IMAGE } from './image'
import type { SandboxResult, SandboxRunInput } from '@/lib/learning'

const env = process.env
const config = {
  enabled: env.SANDBOX_ENABLED !== '0',
  runtime: env.SANDBOX_RUNTIME || '',
  mysqlImage: env.SANDBOX_MYSQL_IMAGE || 'mysql:8.4',
  /** Docker volume name, absolute host path, or `tmpfs` for a throwaway server. */
  mysqlData: env.SANDBOX_MYSQL_DATA || 'codencreatif-mysql-data',
  maxVms: Number(env.SANDBOX_MAX_VMS || 30),
  idleMs: Number(env.SANDBOX_IDLE_MINUTES || 15) * 60_000,
  memory: env.SANDBOX_VM_MEMORY || '256m',
  cpus: env.SANDBOX_VM_CPUS || '0.5',
}
const NETWORK = 'codencreatif-sandbox'
const MYSQL = 'codencreatif-mysql'
const LABEL = 'codencreatif.sandbox'
const RUN_TIMEOUT_S = 10
const MAX_OUTPUT = 200_000
const RUNS_PER_MINUTE = 20
const MYSQL_RETRY_MS = 5 * 60_000
const NO_MYSQL = 'MySQL belum tersedia di server ini. PHP tetap bisa dijalankan tanpa database.'
export const MAX_TERMINALS_PER_USER = 3
export const TERMINAL_MAX_SECONDS = 3600

export class SandboxError extends Error {}

interface DockerResult { code: number; stdout: string; stderr: string; timedOut: boolean; truncated: boolean }

async function docker(args: string[], { stdin, timeoutMs = 60_000, maxBytes = MAX_OUTPUT }: { stdin?: string; timeoutMs?: number; maxBytes?: number } = {}): Promise<DockerResult> {
  let proc: ReturnType<typeof Bun.spawn>
  try {
    proc = Bun.spawn(['docker', ...args], { stdin: stdin === undefined ? 'ignore' : new TextEncoder().encode(stdin), stdout: 'pipe', stderr: 'pipe' })
  } catch {
    throw new SandboxError('Docker tidak ditemukan di server. Sandbox PHP/MySQL belum bisa dipakai.')
  }
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; proc.kill('SIGKILL') }, timeoutMs)
  const read = async (stream: ReadableStream<Uint8Array>) => {
    const chunks: Uint8Array[] = []
    let size = 0, truncated = false
    const reader = stream.getReader()
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      if (size >= maxBytes) { truncated = true; continue }
      chunks.push(r.value.subarray(0, maxBytes - size))
      size += r.value.length
      if (size > maxBytes) truncated = true
    }
    return { text: new TextDecoder().decode(Buffer.concat(chunks)), truncated }
  }
  const [out, err, code] = await Promise.all([read(proc.stdout as ReadableStream<Uint8Array>), read(proc.stderr as ReadableStream<Uint8Array>), proc.exited])
  clearTimeout(timer)
  return { code, stdout: out.text, stderr: err.text, timedOut, truncated: out.truncated || err.truncated }
}

async function must(args: string[], options?: Parameters<typeof docker>[1]) {
  const r = await docker(args, options)
  if (r.code !== 0) throw new SandboxError(`docker ${args[0]} gagal: ${(r.stderr || r.stdout).trim().slice(0, 500)}`)
  return r.stdout.trim()
}

const sqlString = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`

/** `db` is null when the VM was started while MySQL was unavailable. */
interface Vm { name: string; db: string | null; lastActive: number; terminals: number }

function bashrc(db: string | null) {
  return `export PS1='\\[\\e[36m\\]camp@vm\\[\\e[0m\\]:\\[\\e[35m\\]\\w\\[\\e[0m\\]\\$ '
alias ll='ls -la'
echo "PHP $(php -r 'echo PHP_VERSION;') · ${db ? `MySQL di host mysql, database ${db}` : 'MySQL tidak tersedia'}"
echo "Perintah: php index.php · php -a · nano <file>${db ? ' · mysql' : ''}"
`
}

export class SandboxManager {
  private prepared: Promise<void> | null = null
  private mysqlReady = false
  private mysqlPending: Promise<boolean> | null = null
  private mysqlFailedAt = 0
  private readonly vms = new Map<string, Vm>()
  private readonly starting = new Map<string, Promise<Vm>>()
  private readonly running = new Set<string>()
  private readonly runLog = new Map<string, number[]>()
  private reaper: ReturnType<typeof setInterval> | null = null

  get enabled() { return config.enabled }

  /** Builds the VM image and starts the MySQL server once; retried after a failure. */
  prepare() {
    if (!config.enabled) return Promise.reject(new SandboxError('Sandbox PHP/MySQL dinonaktifkan (SANDBOX_ENABLED=0).'))
    this.prepared ??= this.setup().catch((err) => { this.prepared = null; throw err })
    return this.prepared
  }

  private async setup() {
    const info = await docker(['info', '--format', '{{.ServerVersion}}'], { timeoutMs: 15_000 })
    if (info.code !== 0) throw new SandboxError('Docker daemon tidak bisa diakses server. Sandbox PHP/MySQL belum bisa dipakai.')
    // VMs from a previous run lost their in-memory bookkeeping; their workspace is ephemeral anyway.
    const stale = (await docker(['ps', '-aq', '--filter', `label=${LABEL}=vm`])).stdout.split('\n').filter(Boolean)
    if (stale.length) await docker(['rm', '-f', ...stale])
    if ((await docker(['image', 'inspect', SANDBOX_IMAGE])).code !== 0) {
      console.log(`[sandbox] membangun image ${SANDBOX_IMAGE}…`)
      await must(['build', '-q', '-t', SANDBOX_IMAGE, '-'], { stdin: SANDBOX_DOCKERFILE, timeoutMs: 15 * 60_000 })
    }
    if ((await docker(['network', 'inspect', NETWORK])).code !== 0) {
      await must(['network', 'create', '--internal', '--label', `${LABEL}=network`, NETWORK])
    }
    console.log(`[sandbox] PHP siap: ${SANDBOX_IMAGE}${config.runtime ? `, runtime ${config.runtime}` : ''}`)
    void this.mysql()
  }

  /**
   * Starts the shared MySQL server. Optional: PHP keeps working without it, and a failed
   * start is retried at most every few minutes instead of blocking every run.
   */
  private mysql(): Promise<boolean> {
    if (this.mysqlReady) return Promise.resolve(true)
    if (this.mysqlPending) return this.mysqlPending
    if (Date.now() - this.mysqlFailedAt < MYSQL_RETRY_MS) return Promise.resolve(false)
    this.mysqlPending = this.startMysql()
      .catch((err) => {
        console.warn(`[sandbox] MySQL tidak aktif, PHP tetap jalan: ${err instanceof Error ? err.message : err}`)
        return false
      })
      .then((ok) => {
        this.mysqlReady = ok
        if (!ok) this.mysqlFailedAt = Date.now()
        this.mysqlPending = null
        return ok
      })
    return this.mysqlPending
  }

  private async startMysql() {
    const state = await docker(['inspect', '-f', '{{.State.Running}}', MYSQL])
    if (state.code !== 0) {
      const data = config.mysqlData === 'tmpfs' ? ['--tmpfs', '/var/lib/mysql:size=1g'] : ['-v', `${config.mysqlData}:/var/lib/mysql`]
      await must(['run', '-d', '--name', MYSQL, '--label', `${LABEL}=mysql`, '--restart', 'unless-stopped',
        '--network', NETWORK, '--network-alias', 'mysql', '--memory', '768m', ...data,
        '-e', `MYSQL_ROOT_PASSWORD=${randomBytes(24).toString('hex')}`,
        config.mysqlImage, '--performance-schema=OFF', '--innodb-buffer-pool-size=64M', '--skip-name-resolve', '--max-connections=300'])
    } else if (state.stdout.trim() !== 'true') {
      await must(['start', MYSQL])
    }
    // The image's entrypoint first runs a socket-only bootstrap server; wait for TCP.
    for (let i = 0; i < 45; i++) {
      const ping = await docker(['exec', MYSQL, 'sh', '-c', 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqladmin ping -h127.0.0.1 -uroot --silent'], { timeoutMs: 10_000 })
      if (ping.code === 0) { console.log(`[sandbox] MySQL siap: ${config.mysqlImage}`); return true }
      const status = (await docker(['inspect', '-f', '{{.State.Status}}', MYSQL])).stdout.trim()
      if (i >= 2 && (status === 'restarting' || status === 'exited')) break
      await Bun.sleep(2000)
    }
    // Stop a crash-looping server (e.g. disk full) instead of letting it restart forever.
    await docker(['update', '--restart=no', MYSQL])
    await docker(['stop', MYSQL])
    throw new SandboxError(`server tidak merespons. Cek \`docker logs ${MYSQL}\`.`)
  }

  private async rootSql(sql: string) {
    const r = await docker(['exec', '-i', MYSQL, 'sh', '-c', 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -h127.0.0.1 -uroot 2>&1'], { stdin: sql, timeoutMs: 30_000 })
    if (r.code !== 0) throw new SandboxError(`MySQL: ${r.stdout.trim().slice(0, 300)}`)
  }

  /** Each user's VM, MySQL user and database share one stable, non-reversible identifier. */
  private ident(userId: string) { return createHash('sha256').update(userId).digest('hex').slice(0, 16) }

  /** `needDb`: wait for MySQL and fail clearly without it; otherwise use it only if already up. */
  async vm(userId: string, needDb = false): Promise<Vm> {
    await this.prepare()
    let withDb = this.mysqlReady
    if (needDb) withDb = await this.mysql()
    else void this.mysql()
    if (needDb && !withDb) throw new SandboxError(NO_MYSQL)
    const existing = this.vms.get(userId)
    if (existing) {
      const alive = await docker(['inspect', '-f', '{{.State.Running}}', existing.name], { timeoutMs: 10_000 })
      // A VM started before MySQL came up has no credentials; replace it once MySQL is there.
      if (alive.code === 0 && alive.stdout.trim() === 'true' && (existing.db || !withDb || existing.terminals > 0)) {
        if (needDb && !existing.db) throw new SandboxError('Tutup terminal VM lalu coba lagi agar VM tersambung ke MySQL.')
        existing.lastActive = Date.now()
        return existing
      }
      this.vms.delete(userId)
    }
    let pending = this.starting.get(userId)
    if (!pending) {
      pending = this.createVm(userId, withDb).finally(() => this.starting.delete(userId))
      this.starting.set(userId, pending)
    }
    return pending
  }

  private async createVm(userId: string, withDb: boolean): Promise<Vm> {
    if (this.vms.size >= config.maxVms) throw new SandboxError('Semua VM sedang dipakai. Coba lagi beberapa menit lagi.')
    const id = this.ident(userId)
    const name = `codencreatif-vm-${id}`
    const db = withDb ? `u_${id}` : null
    const password = randomBytes(18).toString('hex')
    if (db) await this.rootSql(`CREATE DATABASE IF NOT EXISTS \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS ${sqlString(db)}@'%' IDENTIFIED BY ${sqlString(password)};
ALTER USER ${sqlString(db)}@'%' IDENTIFIED BY ${sqlString(password)} WITH MAX_USER_CONNECTIONS 10 MAX_QUERIES_PER_HOUR 20000;
GRANT ALL PRIVILEGES ON \`${db}\`.* TO ${sqlString(db)}@'%';`)
    await docker(['rm', '-f', name])
    await must(['run', '-d', '--name', name, '--hostname', 'camp-vm', '--label', `${LABEL}=vm`, '--init',
      ...(config.runtime ? ['--runtime', config.runtime] : []),
      '--network', NETWORK, '--read-only',
      '--tmpfs', '/workspace:rw,size=64m,uid=1000,gid=1000,mode=0755', '--tmpfs', '/home/camp:rw,size=8m,uid=1000,gid=1000,mode=0700', '--tmpfs', '/tmp:rw,size=32m,mode=1777',
      '--memory', config.memory, '--memory-swap', config.memory, '--cpus', config.cpus, '--pids-limit', '128',
      '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', '1000:1000',
      ...(db ? ['-e', 'DB_HOST=mysql', '-e', `DB_NAME=${db}`, '-e', `DB_USER=${db}`, '-e', `DB_PASS=${password}`] : []),
      SANDBOX_IMAGE, 'sleep', 'infinity'])
    if (db) await must(['exec', '-i', name, 'sh', '-c', 'umask 077; cat > /home/camp/.my.cnf'], {
      stdin: `[client]\nhost=mysql\nuser=${db}\npassword=${password}\n[mysql]\ndatabase=${db}\n[mariadb-client]\ndatabase=${db}\n`,
    })
    await must(['exec', '-i', name, 'sh', '-c', 'cat > /home/camp/.bashrc'], { stdin: bashrc(db) })
    const vm: Vm = { name, db, lastActive: Date.now(), terminals: 0 }
    this.vms.set(userId, vm)
    this.reaper ??= setInterval(() => void this.reap(), 60_000)
    return vm
  }

  private async reap() {
    const now = Date.now()
    for (const [userId, vm] of this.vms) {
      if (vm.terminals > 0 || this.running.has(userId) || now - vm.lastActive < config.idleMs) continue
      this.vms.delete(userId)
      await docker(['rm', '-f', vm.name])
    }
  }

  private limit(userId: string) {
    const now = Date.now()
    const recent = (this.runLog.get(userId) ?? []).filter((t) => now - t < 60_000)
    if (recent.length >= RUNS_PER_MINUTE) throw new SandboxError('Terlalu sering menjalankan kode. Tunggu sebentar.')
    recent.push(now)
    this.runLog.set(userId, recent)
  }

  /** Writes the files into /workspace (shared with the terminal) and runs them. */
  async run(userId: string, input: SandboxRunInput): Promise<SandboxResult> {
    if (this.running.has(userId)) throw new SandboxError('Kode sebelumnya masih berjalan.')
    this.limit(userId)
    this.running.add(userId)
    try {
      const hasSetup = input.runtime === 'php' && Boolean(input.sql?.trim())
      const vm = await this.vm(userId, input.runtime === 'mysql' || hasSetup)
      const files = input.runtime === 'php' ? { 'index.php': input.php ?? '', 'setup.sql': input.sql ?? '' } : { 'query.sql': input.sql ?? '' }
      for (const [file, content] of Object.entries(files)) {
        await must(['exec', '-i', vm.name, 'sh', '-c', `cat > /workspace/${file}`], { stdin: content, timeoutMs: 15_000 })
      }
      const t = `timeout -s KILL ${RUN_TIMEOUT_S}`
      const script = input.runtime === 'php'
        ? `cd /workspace && if [ -n "$(tr -d ' \\t\\r\\n' < setup.sql)" ]; then ${t} mysql < setup.sql 2>&1 || exit $?; fi; ${t} php index.php 2>&1`
        : `cd /workspace && ${t} mysql --table -vvv < query.sql 2>&1`
      const started = Date.now()
      const r = await docker(['exec', vm.name, 'sh', '-c', script], { timeoutMs: (RUN_TIMEOUT_S + 10) * 1000 })
      vm.lastActive = Date.now()
      return { output: r.stdout + r.stderr, exitCode: r.code, timedOut: r.code === 137 || r.timedOut, truncated: r.truncated, durationMs: Date.now() - started }
    } finally {
      this.running.delete(userId)
    }
  }

  /** Drops and recreates the user's database. */
  async resetDatabase(userId: string) {
    const vm = await this.vm(userId, true)
    this.limit(userId)
    await this.rootSql(`DROP DATABASE IF EXISTS \`${vm.db}\`; CREATE DATABASE \`${vm.db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`)
    return null
  }

  /** Docker command for an interactive program inside the user's VM (run under a PTY). */
  async terminalCommand(userId: string, mode: 'shell' | 'mysql' | 'php') {
    const vm = await this.vm(userId, mode === 'mysql')
    if (vm.terminals >= MAX_TERMINALS_PER_USER) throw new SandboxError(`Maksimal ${MAX_TERMINALS_PER_USER} terminal terbuka sekaligus.`)
    const program = mode === 'mysql' ? ['mysql'] : mode === 'php' ? ['php', '-a'] : ['bash', '--rcfile', '/home/camp/.bashrc', '-i']
    vm.terminals++
    vm.lastActive = Date.now()
    let released = false
    return {
      command: ['docker', 'exec', '-it', '-e', 'TERM=xterm-256color', '-w', '/workspace', vm.name, 'timeout', '--foreground', '-s', 'KILL', String(TERMINAL_MAX_SECONDS), ...program],
      touch: () => { vm.lastActive = Date.now() },
      release: () => { if (!released) { released = true; vm.terminals--; vm.lastActive = Date.now() } },
    }
  }

  /** Removes every VM synchronously; the MySQL server keeps running for the next start. */
  shutdown() {
    if (this.reaper) clearInterval(this.reaper)
    const names = [...this.vms.values()].map((vm) => vm.name)
    if (names.length) Bun.spawnSync(['docker', 'rm', '-f', ...names], { stdout: 'ignore', stderr: 'ignore' })
  }
}

export const sandbox = new SandboxManager()
