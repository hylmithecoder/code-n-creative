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
  /** Disk a participant's database may use before writes are revoked. */
  dbQuotaBytes: Number(env.SANDBOX_DB_QUOTA_MB || 50) * 1024 * 1024,
  /** Participant queries running longer than this are killed on the server. */
  querySeconds: Number(env.SANDBOX_QUERY_SECONDS || 15),
}
const NETWORK = 'codencreatif-sandbox'
const MYSQL = 'codencreatif-mysql'
const LABEL = 'codencreatif.sandbox'
const RUN_TIMEOUT_S = 10
const MAX_OUTPUT = 200_000
const RUNS_PER_MINUTE = 20
const MYSQL_RETRY_MS = 5 * 60_000
const GUARD_INTERVAL_MS = 10_000
const NO_MYSQL = 'MySQL belum tersedia di server ini. PHP tetap bisa dijalankan tanpa database.'
const OVER_QUOTA = `Woi, database kamu udah lewat kuota ${config.dbQuotaBytes / 1024 / 1024} MB! Sadar diri dikit lah. Sekarang cuma bisa dibaca; hapus tabel yang gede (DROP TABLE) atau reset database dulu.`
// MySQL's own messages cannot be translated, so known errors get an Indonesian explanation
// appended. Matched on the message text, which the mysql CLI, PDO and mysqli all print.
const HINTS: [RegExp, string][] = [
  [/command denied to user|Access denied for user .* to database|Access denied; you need|Loading local data is disabled/, 'Eits, perintah itu dilarang di sandbox ini (misalnya CREATE EVENT, GRANT, atau ngintip database orang). Mau ngapain hayo?'],
  [/Storage engine \w+ is disabled/,'Engine itu dimatikan di sandbox. Pakai InnoDB aja, hapus bagian ENGINE=... dari CREATE TABLE.'],
  [/Recursive query aborted after/, 'Rekursinya kebablasan (lebih dari 1000 putaran). Kasih kondisi berhenti di WITH RECURSIVE, misalnya WHERE i < 100.'],
  [/Query execution was interrupted/,`Query kamu kelamaan (lebih dari ${config.querySeconds} detik), jadi dimatikan server. Cek lagi JOIN atau loop-nya, kasian servernya ngos-ngosan.`],
]

// Server flags against participants attacking the shared server: no binlog or events,
// capped temp space, a server-side SELECT timeout and only the InnoDB engine (quota-able).
const MYSQL_ARGS = ['--performance-schema=OFF', '--innodb-buffer-pool-size=64M', '--skip-name-resolve', '--max-connections=300',
  '--disable-log-bin', '--innodb-redo-log-capacity=8M', '--event-scheduler=OFF', '--local-infile=OFF',
  '--innodb-temp-data-file-path=ibtmp1:12M:autoextend:max:256M', '--temptable-max-ram=64M',
  `--max-execution-time=${config.querySeconds * 1000}`,
  '--disabled-storage-engines=MyISAM,MEMORY,ARCHIVE,CSV,BLACKHOLE,FEDERATED,MRG_MYISAM']
/** Changes whenever the server definition does, so an outdated container gets recreated. */
const MYSQL_CONFIG = createHash('sha256').update(JSON.stringify([config.mysqlImage, config.mysqlData, MYSQL_ARGS])).digest('hex').slice(0, 12)
// Everything except EVENT (scheduled queries that outlive the VM), CREATE TEMPORARY TABLES
// (session tablespaces escape the quota) and GRANT OPTION.
const GRANTS = 'SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, LOCK TABLES, CREATE VIEW, SHOW VIEW, CREATE ROUTINE, ALTER ROUTINE, EXECUTE, TRIGGER'
// Over quota: read, and free space by dropping tables.
const READONLY_GRANTS = 'SELECT, DELETE, DROP, LOCK TABLES, SHOW VIEW, EXECUTE'
const DB_NAME = /^u_[0-9a-f]{16}$/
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

function grantSql(db: string, writable: boolean) {
  return `REVOKE IF EXISTS ALL PRIVILEGES ON \`${db}\`.* FROM ${sqlString(db)}@'%';
GRANT ${writable ? GRANTS : READONLY_GRANTS} ON \`${db}\`.* TO ${sqlString(db)}@'%';`
}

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
  /** Databases whose write privileges were revoked for exceeding the quota. */
  private readonly overQuota = new Set<string>()
  private reaper: ReturnType<typeof setInterval> | null = null
  private guard: ReturnType<typeof setInterval> | null = null
  private guarding = false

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
        else this.guard ??= setInterval(() => void this.enforceLimits(), GUARD_INTERVAL_MS)
        this.mysqlPending = null
        return ok
      })
    return this.mysqlPending
  }

  private async startMysql() {
    const state = await docker(['inspect', '-f', `{{.State.Running}} {{index .Config.Labels "${LABEL}.config"}}`, MYSQL])
    const [running, current] = state.stdout.trim().split(' ')
    if (state.code !== 0 || current !== MYSQL_CONFIG) {
      // An existing data directory keeps the root password it was initialised with.
      let password = randomBytes(24).toString('hex')
      if (state.code === 0) {
        const envs = await must(['inspect', '-f', '{{range .Config.Env}}{{println .}}{{end}}', MYSQL])
        password = envs.split('\n').find((e) => e.startsWith('MYSQL_ROOT_PASSWORD='))?.slice(20) || password
        console.log('[sandbox] konfigurasi MySQL berubah, container dibuat ulang (data tetap)…')
        await docker(['stop', '-t', '30', MYSQL], { timeoutMs: 60_000 })
        await must(['rm', '-f', MYSQL])
      }
      const data = config.mysqlData === 'tmpfs' ? ['--tmpfs', '/var/lib/mysql:size=1g'] : ['-v', `${config.mysqlData}:/var/lib/mysql`]
      await must(['run', '-d', '--name', MYSQL, '--label', `${LABEL}=mysql`, '--label', `${LABEL}.config=${MYSQL_CONFIG}`, '--restart', 'unless-stopped',
        '--network', NETWORK, '--network-alias', 'mysql', '--memory', '768m', ...data,
        // root only over the local socket: VMs cannot even attempt a root login.
        '-e', `MYSQL_ROOT_PASSWORD=${password}`, '-e', 'MYSQL_ROOT_HOST=localhost',
        config.mysqlImage, ...MYSQL_ARGS])
    } else if (running !== 'true') {
      await must(['start', MYSQL])
    }
    // The image's entrypoint first runs a socket-only bootstrap server; wait for TCP.
    // `mysqladmin ping` succeeds on "access denied" too, so no account is needed.
    for (let i = 0; i < 45; i++) {
      const ping = await docker(['exec', MYSQL, 'mysqladmin', 'ping', '-h127.0.0.1', '-uping', '--silent'], { timeoutMs: 10_000 })
      if (ping.code === 0) {
        // Servers created before MYSQL_ROOT_HOST=localhost still have a network root account.
        await this.rootSql("DROP USER IF EXISTS 'root'@'%';")
        console.log(`[sandbox] MySQL siap: ${config.mysqlImage}`)
        return true
      }
      const status = (await docker(['inspect', '-f', '{{.State.Status}}', MYSQL])).stdout.trim()
      if (i >= 2 && (status === 'restarting' || status === 'exited')) break
      await Bun.sleep(2000)
    }
    // Stop a crash-looping server (e.g. disk full) instead of letting it restart forever.
    await docker(['update', '--restart=no', MYSQL])
    await docker(['stop', MYSQL])
    throw new SandboxError(`server tidak merespons. Cek \`docker logs ${MYSQL}\`.`)
  }

  /** Runs SQL as root over the socket; returns tab-separated rows. `force` continues past and ignores errors. */
  private async rootSql(sql: string, { force = false } = {}) {
    const r = await docker(['exec', '-i', MYSQL, 'sh', '-c', `MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot -N -B${force ? ' -f' : ''} 2>&1`], { stdin: sql, timeoutMs: 30_000 })
    if (r.code !== 0 && !force) throw new SandboxError(`MySQL: ${r.stdout.trim().slice(0, 300)}`)
    return r.stdout
  }

  /**
   * Kills participant queries running past SANDBOX_QUERY_SECONDS (the client's timeout
   * leaves them running on the server) and makes databases over quota read-only.
   */
  async enforceLimits() {
    if (this.guarding || !this.mysqlReady) return
    this.guarding = true
    try {
      const slow = (await this.rootSql(`SELECT ID FROM information_schema.PROCESSLIST WHERE USER LIKE 'u\\_%' AND COMMAND NOT IN ('Sleep', 'Killed') AND TIME > ${config.querySeconds};`))
        .split('\n').filter((id) => /^\d+$/.test(id))
      if (slow.length) await this.rootSql(slow.map((id) => `KILL QUERY ${id};`).join('\n'), { force: true })

      const sizes = new Map<string, number>()
      const rows = await this.rootSql("SELECT SUBSTRING_INDEX(NAME, '/', 1), SUM(ALLOCATED_SIZE) FROM information_schema.INNODB_TABLESPACES WHERE NAME LIKE 'u\\_%/%' GROUP BY 1;")
      for (const [db, bytes] of rows.split('\n').map((line) => line.split('\t'))) if (DB_NAME.test(db)) sizes.set(db, Number(bytes))
      for (const [db, bytes] of sizes) {
        if (bytes <= config.dbQuotaBytes || this.overQuota.has(db)) continue
        // Database privileges only change on the next USE, so drop open sessions too.
        const ids = (await this.rootSql(`SELECT ID FROM information_schema.PROCESSLIST WHERE USER = ${sqlString(db)};`)).split('\n').filter((id) => /^\d+$/.test(id))
        await this.rootSql(grantSql(db, false))
        if (ids.length) await this.rootSql(ids.map((id) => `KILL ${id};`).join('\n'), { force: true })
        this.overQuota.add(db)
        console.warn(`[sandbox] ${db} melebihi kuota (${Math.round(bytes / 1024 / 1024)} MB), dibuat read-only`)
      }
      for (const db of this.overQuota) {
        if ((sizes.get(db) ?? 0) > config.dbQuotaBytes) continue
        await this.rootSql(grantSql(db, true))
        this.overQuota.delete(db)
      }
    } catch (err) {
      console.warn(`[sandbox] pengawasan MySQL gagal: ${err instanceof Error ? err.message : err}`)
    } finally {
      this.guarding = false
    }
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
${grantSql(db, !this.overQuota.has(db))}`)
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
    if (recent.length >= RUNS_PER_MINUTE) throw new SandboxError('Santai bos, jangan spam Run terus. Tunggu sebentar baru coba lagi.')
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
      const overQuota = Boolean(vm.db && this.overQuota.has(vm.db))
      const output = r.stdout + r.stderr
      // Over quota, "denied" is expected and already explained at the top.
      const hints = HINTS.filter(([code], i) => code.test(output) && !(overQuota && i === 0)).map(([, hint]) => `\n\n→ ${hint}`).join('')
      return { output: (overQuota ? `${OVER_QUOTA}\n\n` : '') + output + hints, exitCode: r.code, timedOut: r.code === 137 || r.timedOut, truncated: r.truncated, durationMs: Date.now() - started }
    } finally {
      this.running.delete(userId)
    }
  }

  /** Drops and recreates the user's database. */
  async resetDatabase(userId: string) {
    const vm = await this.vm(userId, true)
    this.limit(userId)
    await this.rootSql(`DROP DATABASE IF EXISTS \`${vm.db}\`; CREATE DATABASE \`${vm.db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
${grantSql(vm.db!, true)}`)
    this.overQuota.delete(vm.db!)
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
    if (this.guard) clearInterval(this.guard)
    const names = [...this.vms.values()].map((vm) => vm.name)
    if (names.length) Bun.spawnSync(['docker', 'rm', '-f', ...names], { stdout: 'ignore', stderr: 'ignore' })
  }
}

export const sandbox = new SandboxManager()
