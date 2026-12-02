'use client'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { MarkdownContent } from './MarkdownContent'
import { realtime } from '@/lib/realtime/client'
import { codeSchema, fileLabel, RUNTIME_FILES, type CodeFiles, type CodeLanguage } from '@/lib/learning'
import type { ExerciseDetail } from '@/lib/realtime/protocol'
import { Button } from './Button'
import { Alert } from './Alert'
import { CodePreview } from './CodePreview'
import { SandboxRunner } from './SandboxRunner'
import { ConfirmDialog } from './ConfirmDialog'
import { isPastDue } from '@/lib/camp'
import styles from './learning.module.css'
const Editor=dynamic(()=>import('./CodeEditor'),{ssr:false})

export function CodingWorkspace({data,userId}:{data:ExerciseDetail;userId:string}) {
  const ex=data.exercise
  const [code,setCode]=useState<CodeFiles>(ex.starter_code)
  const runtime=ex.runtime??'web'
  const files=RUNTIME_FILES[runtime]
  const [language,setLanguage]=useState<CodeLanguage>(files[0])
  const [tab,setTab]=useState('editor')
  const [status,setStatus]=useState('Memuat draft…')
  const [ready,setReady]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [reset,setReset]=useState(false)
  const version=useRef(0)
  const saved=useRef('')
  const [blocked,setBlocked]=useState(false)
  const running=useRef(false)
  const current=useRef(code)
  const key=`camp-code:${userId}:${ex.id}`
  const locked=data.submission?.status==='approved'||isPastDue(ex)
  useEffect(()=>{
    let active=true
    realtime.request('coding.draft',{exerciseId:ex.id}).then(d=>{
      if(!active)return
      let next=d?.code??data.submission?.code??ex.starter_code
      version.current=d?.version??0
      saved.current=JSON.stringify(next)
      setStatus('Tersimpan')
      try{
        const local=JSON.parse(localStorage.getItem(key)??'null')
        if(local&&codeSchema.safeParse(local.code).success&&JSON.stringify(local.code)!==saved.current){
          if(local.version===version.current){next=local.code;setStatus('Draft lokal dipulihkan.')}
          else {next=local.code;setBlocked(true);setError('Draft server berubah. Salin kode lokal bila diperlukan, lalu muat ulang draft server.');setStatus('Konflik draft')}
        }
      }catch{/* Storage may be unavailable. */}
      current.current=next;setCode(next);setReady(true)
    }).catch(e=>setError(String(e.message)))
    return ()=>{active=false}
    // Load once per participant/exercise; live review updates must not overwrite unsaved code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[ex.id,userId])
  function change(next:CodeFiles){
    current.current=next;setCode(next)
    try{localStorage.setItem(key,JSON.stringify({version:version.current,code:next}))}catch{setStatus('Cadangan lokal tidak tersedia')}
  }
  async function persist(submit=false){
    if(!ready||running.current||blocked||locked)return
    running.current=true;setBusy(true);setError('');setStatus('Menyimpan…')
    const snapshot=current.current
    try{
      if(submit){await realtime.request('coding.submit',{exerciseId:ex.id,code:snapshot,version:version.current});version.current+=1}
      else {const d=await realtime.request('coding.save',{exerciseId:ex.id,code:snapshot,version:version.current});version.current=d.version}
      saved.current=JSON.stringify(snapshot)
      try{localStorage.setItem(key,JSON.stringify({version:version.current,code:current.current}))}catch{}
      setStatus(submit?'Terkumpul. Menunggu review panitia.':'Tersimpan')
    }catch(e){
      const message=e instanceof Error?e.message:'Gagal menyimpan.'
      if(message.includes('Konflik'))setBlocked(true)
      setError(message);setStatus('Belum tersimpan')
    }finally{running.current=false;setBusy(false)}
  }
  useEffect(()=>{
    if(!ready||locked||error||blocked||JSON.stringify(code)===saved.current)return
    const timer=setTimeout(()=>{void persist()},1200)
    return ()=>clearTimeout(timer)
    // busy becoming false also flushes edits typed while the previous save was in flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[code,ready,locked,busy])
  useEffect(()=>{ const warn=(e:BeforeUnloadEvent)=>{if(JSON.stringify(current.current)!==saved.current){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn) },[])
  return <div className={styles.stack}>
    {error&&<Alert type="error">{error}</Alert>}
    <div className={styles.row}><span role="status" className={styles.muted}>{status}</span>{error&&<Button variant="secondary" onClick={()=>void persist()}>Coba simpan</Button>}{blocked&&<Button variant="secondary" onClick={()=>{localStorage.removeItem(key);window.location.reload()}}>Muat draft server</Button>}</div>
    <div className={styles.mobileTabs}>{['materi','editor','preview'].map(t=><Button key={t} variant={tab===t?'primary':'ghost'} onClick={()=>setTab(t)}>{t}</Button>)}</div>
    <section className={`${styles.markdown} ${tab!=='materi'?styles.mobileHidden:''}`}><MarkdownContent>{ex.material}</MarkdownContent>{ex.checklist.length>0&&<><h3>Target latihan</h3><ul>{ex.checklist.map((s,i)=><li key={i}>{s}</li>)}</ul></>}</section>
    <div className={styles.grid}>
      <section className={`${styles.stack} ${tab!=='editor'?styles.mobileHidden:''}`}>
        <div className={styles.row}>{files.map(l=><Button key={l} variant={l===language?'primary':'ghost'} onClick={()=>setLanguage(l)}>{fileLabel(l,runtime)}</Button>)}</div>
        <Editor language={language} value={code[language]??''} readOnly={!ready||locked} onChange={text=>change({...current.current,[language]:text})}/>
        <div className={styles.row}><Button variant="secondary" disabled={locked||!ready||busy} onClick={()=>setReset(true)}>Reset ke kode awal</Button><Button disabled={locked||!ready||busy||blocked} onClick={()=>void persist(true)}>Kumpulkan</Button></div>
      </section>
      <div className={tab!=='preview'?styles.mobileHidden:''}>{runtime==='web'?<CodePreview code={code}/>:<SandboxRunner runtime={runtime} code={code}/>}</div>
    </div>
    <ConfirmDialog open={reset} title="Reset kode?" message="Kode di editor akan diganti dengan kode awal latihan." onCancel={()=>setReset(false)} onConfirm={()=>{change(ex.starter_code);setReset(false)}}/>
  </div>
}
