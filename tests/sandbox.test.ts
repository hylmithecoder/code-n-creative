import { afterAll, expect, test } from 'bun:test'

// Explicit opt-in: needs a Docker daemon and starts the real VM image + MySQL server.
//   SANDBOX_TEST=1 SANDBOX_MYSQL_DATA=tmpfs bun test tests/sandbox.test.ts
// Small limits so the abuse tests below trip them quickly; read when the module loads.
process.env.SANDBOX_DB_QUOTA_MB ??= '1'
process.env.SANDBOX_QUERY_SECONDS ??= '2'
const { sandbox } = await import('../server/sandbox/manager')
const suite = process.env.SANDBOX_TEST === '1' ? test : test.skip
const user = crypto.randomUUID()
const other = crypto.randomUUID()
afterAll(() => sandbox.shutdown())

suite('PHP 8.5 runs in the VM and reaches the private MySQL database', async () => {
  const r = await sandbox.run(user, {
    runtime: 'php',
    sql: 'DROP TABLE IF EXISTS mhs; CREATE TABLE mhs (id INT PRIMARY KEY, nama VARCHAR(50)); INSERT INTO mhs VALUES (1, "Budi");',
    php: `<?php
$pdo = new PDO('mysql:host=' . getenv('DB_HOST') . ';dbname=' . getenv('DB_NAME'), getenv('DB_USER'), getenv('DB_PASS'));
echo PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION, ' ', $pdo->query('SELECT nama FROM mhs')->fetchColumn();`,
  })
  expect(r.output).toBe('8.5 Budi')
  expect(r.exitCode).toBe(0)
}, 15 * 60_000)

suite('MySQL runtime prints tables and errors', async () => {
  const ok = await sandbox.run(user, { runtime: 'mysql', sql: 'SELECT nama FROM mhs;' })
  expect(ok.output).toContain('| Budi |')
  const bad = await sandbox.run(user, { runtime: 'mysql', sql: 'SELECT * FROM tidak_ada;' })
  expect(bad.exitCode).not.toBe(0)
  expect(bad.output).toContain("doesn't exist")
}, 120_000)

suite('databases are private per user', async () => {
  const visible = await sandbox.run(other, { runtime: 'mysql', sql: "SELECT CONCAT('dbs=', COUNT(*)) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'u\\_%';" })
  expect(visible.output).toContain('dbs=1')
  const own = await sandbox.run(other, { runtime: 'mysql', sql: 'SHOW TABLES;' })
  expect(own.output).not.toContain('mhs')
}, 120_000)

suite('no internet, runaway code is killed', async () => {
  const net = await sandbox.run(user, { runtime: 'php', php: '<?php var_dump(@fsockopen("1.1.1.1", 80, $e, $s, 3));' })
  expect(net.output).toContain('bool(false)')
  const loop = await sandbox.run(user, { runtime: 'php', php: '<?php while (true) {}' })
  expect(loop.exitCode).not.toBe(0)
}, 120_000)

suite('participants cannot schedule events or use unquota-able engines', async () => {
  const event = await sandbox.run(user, { runtime: 'mysql', sql: 'CREATE EVENT spam ON SCHEDULE EVERY 1 SECOND DO SELECT 1;' })
  expect(event.output).toContain('denied')
  expect(event.output).toContain('dilarang')
  const memory = await sandbox.run(user, { runtime: 'mysql', sql: 'CREATE TABLE ram (a INT) ENGINE=MEMORY;' })
  expect(memory.output).toContain('disabled')
  expect(memory.output).toContain('InnoDB')
}, 120_000)

suite('queries left running after the client timeout are killed on the server', async () => {
  // DO is not a SELECT, so max_execution_time does not stop it. Either the periodic guard
  // kills it first (a killed SLEEP returns 1 without an error) or the client times out
  // after 10 s and the explicit call below kills it.
  const r = await sandbox.run(other, { runtime: 'mysql', sql: 'DO SLEEP(120);' })
  expect(r.durationMs).toBeLessThan(20_000)
  await sandbox.enforceLimits()
  const left = await sandbox.run(other, { runtime: 'mysql', sql: "SELECT CONCAT('sleeping=', COUNT(*)) FROM information_schema.PROCESSLIST WHERE INFO LIKE 'DO SLEEP%';" })
  expect(left.output).toContain('sleeping=0')
}, 120_000)

suite('a database over quota becomes read-only until it is reset', async () => {
  await sandbox.run(user, { runtime: 'mysql', sql: "CREATE TABLE big (b LONGBLOB); INSERT INTO big VALUES (REPEAT('x', 1000000)), (REPEAT('y', 1000000)), (REPEAT('z', 1000000));" })
  await sandbox.enforceLimits()
  const blocked = await sandbox.run(user, { runtime: 'mysql', sql: "INSERT INTO big VALUES ('lagi');" })
  expect(blocked.output).toContain('kuota')
  expect(blocked.output).toContain('denied')
  expect(blocked.output).not.toContain('dilarang')
  const read = await sandbox.run(user, { runtime: 'mysql', sql: "SELECT CONCAT('rows=', COUNT(*)) FROM big;" })
  expect(read.output).toContain('rows=3')
}, 120_000)

suite('reset empties the database', async () => {
  await sandbox.resetDatabase(user)
  const r = await sandbox.run(user, { runtime: 'mysql', sql: 'SHOW TABLES;' })
  expect(r.output).not.toContain('mhs')
  const write = await sandbox.run(user, { runtime: 'mysql', sql: "CREATE TABLE lagi (a INT); INSERT INTO lagi VALUES (1); SELECT CONCAT('ok=', COUNT(*)) FROM lagi;" })
  expect(write.output).not.toContain('kuota')
  expect(write.output).toContain('ok=1')
}, 120_000)
