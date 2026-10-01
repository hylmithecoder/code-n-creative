'use client'
import { useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import type { CodeFiles } from '@/lib/learning'
import { previewDocument } from '@/lib/code-preview'
import styles from './learning.module.css'

export function CodePreview({code}:{code:CodeFiles}) {
  const frame=useRef<HTMLIFrameElement>(null)
  const channel=useRef('')
  const [document,setDocument]=useState('')
  const [logs,setLogs]=useState<string[]>([])
  useEffect(()=>{
    function receive(e:MessageEvent){
      if(e.source!==frame.current?.contentWindow||!channel.current||e.data?.channel!==channel.current||typeof e.data.text!=='string'||!['log','warn','error','info'].includes(e.data.level))return
      setLogs(old=>old.length>=100?old:[...old,`[${e.data.level}] ${e.data.text.slice(0,4000)}`])
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[])
  function run(){ channel.current=crypto.randomUUID();setLogs([]);setDocument(previewDocument(code,channel.current)) }
  return <section className={styles.stack}>
    <div className={styles.row}><Button onClick={run}>Jalankan</Button><Button variant="ghost" onClick={()=>{setDocument('');channel.current=''}}>Tutup preview</Button></div>
    {document?<iframe ref={frame} title="Hasil HTML CSS JavaScript" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={document} className={styles.preview}/>:<p className={styles.muted}>Tekan Jalankan untuk melihat hasil kode.</p>}
    <pre className={styles.console} aria-label="Console">{logs.length?logs.join('\n'):'Console: belum ada keluaran.'}</pre>
  </section>
}
