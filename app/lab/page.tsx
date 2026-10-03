'use client'
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { RequireAuth } from '@/components/RequireAuth'
import { Page, PageHeader } from '@/components/Page'
import { Button } from '@/components/Button'
import { SandboxRunner } from '@/components/SandboxRunner'
import { codeSchema, emptyCode, fileLabel, RUNTIME_FILES, type CodeFiles, type CodeLanguage } from '@/lib/learning'
import styles from '@/components/learning.module.css'
const Editor = dynamic(() => import('@/components/CodeEditor'), { ssr: false })

const SAMPLE: CodeFiles = {
  ...emptyCode,
  php: `<?php
$pdo = new PDO('mysql:host=' . getenv('DB_HOST') . ';dbname=' . getenv('DB_NAME'), getenv('DB_USER'), getenv('DB_PASS'));
foreach ($pdo->query('SELECT id, nama FROM mahasiswa') as $row) {
    echo "{$row['id']}. {$row['nama']}\\n";
}
`,
  sql: `CREATE TABLE IF NOT EXISTS mahasiswa (id INT PRIMARY KEY AUTO_INCREMENT, nama VARCHAR(100) NOT NULL);
INSERT INTO mahasiswa (nama) SELECT 'Budi' WHERE NOT EXISTS (SELECT 1 FROM mahasiswa);
SELECT * FROM mahasiswa;
`,
}

/** Free-form PHP & MySQL playground in the user's own sandbox VM. */
function Lab({ userId }: { userId: string }) {
  const key = `camp-lab:${userId}`
  const [runtime, setRuntime] = useState<'php' | 'mysql'>('php')
  const [language, setLanguage] = useState<CodeLanguage>('php')
  const [code, setCode] = useState<CodeFiles>(SAMPLE)
  useEffect(() => {
    try {
      const saved = codeSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null'))
      // Restoring browser-only state after mount keeps the static export hydration-safe.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved.success) setCode(saved.data)
    } catch { /* Storage may be unavailable. */ }
  }, [key])
  function change(next: CodeFiles) {
    setCode(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Ignore. */ }
  }
  const files = RUNTIME_FILES[runtime]
  return <Page>
    <PageHeader kicker="lab" title="Lab PHP & MySQL" description="VM pribadi berisi PHP 8.5 dan database MySQL 8.4 milikmu sendiri. Cocok untuk mencoba kode di luar latihan." />
    <div className={styles.row}>
      {(['php', 'mysql'] as const).map(r => <Button key={r} variant={runtime === r ? 'primary' : 'ghost'} onClick={() => { setRuntime(r); setLanguage(RUNTIME_FILES[r][0]) }}>{r === 'php' ? 'PHP' : 'MySQL'}</Button>)}
    </div>
    <div className={styles.grid}>
      <section className={styles.stack}>
        <div className={styles.row}>{files.map(l => <Button key={l} variant={l === language ? 'secondary' : 'ghost'} onClick={() => setLanguage(l)}>{fileLabel(l, runtime)}</Button>)}</div>
        <Editor language={language} value={code[language] ?? ''} onChange={text => change({ ...code, [language]: text })} />
        <p className={styles.muted}>{runtime === 'php' ? 'setup.sql (opsional) dijalankan dulu, lalu index.php.' : 'Query dijalankan berurutan dan berhenti pada error pertama.'} Kode tersimpan di browser ini.</p>
      </section>
      <SandboxRunner runtime={runtime} code={code} />
    </div>
  </Page>
}

export default function LabPage() {
  return <RequireAuth>{profile => <Lab userId={profile.id} />}</RequireAuth>
}
