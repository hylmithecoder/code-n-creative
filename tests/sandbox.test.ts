import { afterAll, expect, test } from 'bun:test'
import { sandbox } from '../server/sandbox/manager'

// Explicit opt-in: needs a Docker daemon and starts the real VM image + MySQL server.
//   SANDBOX_TEST=1 SANDBOX_MYSQL_DATA=tmpfs bun test tests/sandbox.test.ts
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

suite('reset empties the database', async () => {
  await sandbox.resetDatabase(user)
  const r = await sandbox.run(user, { runtime: 'mysql', sql: 'SHOW TABLES;' })
  expect(r.output).not.toContain('mhs')
}, 120_000)
