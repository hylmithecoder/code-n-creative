'use client'
import { useState } from 'react'
import { RequireAuth } from '@/components/RequireAuth'
import { Page, PageHeader } from '@/components/Page'
import { Field } from '@/components/Field'
import { Button } from '@/components/Button'
import { ErrorState, LoadingState } from '@/components/States'
import { useLive } from '@/lib/hooks/useLive'
import { realtime } from '@/lib/realtime/client'
import type { ContentEntity } from '@/lib/learning'
import styles from '@/components/learning.module.css'
function Content(){
  const [entity,setEntity]=useState<ContentEntity>('exercise'),[search,setSearch]=useState(''),[offset,setOffset]=useState(0)
  const state=useLive(()=>realtime.request('content.list',{entity,search,offset,limit:30}),['exercises','camp_sessions','learning_paths'],[entity,search,offset])
  return <Page><PageHeader kicker="panitia" title="Semua konten & arsip" actions={<Button href={`/admin/editor?entity=${entity}`}>Buat baru</Button>}/>
    <div className={styles.grid}><Field label="Jenis konten" options={[{value:'exercise',label:'Latihan'},{value:'schedule',label:'Jadwal'},{value:'path',label:'Path'}]} selectProps={{value:entity,onChange:e=>{setEntity(e.target.value as ContentEntity);setOffset(0)}}}/><Field label="Cari judul" inputProps={{value:search,onChange:e=>{setSearch(e.target.value);setOffset(0)}}}/></div>
    {state.loading?<LoadingState/>:state.error?<ErrorState message={state.error}/>:state.data?.map(row=><article className={`${styles.box} ${styles.row}`} key={row.id}><div><strong>{String(row.title)}</strong><p className={styles.muted}>{row.archived?'Arsip':entity==='exercise'?row.is_published?'Terbit':'Draft':entity==='path'&&!row.is_active?'Nonaktif':'Aktif'} · versi {row.version}</p></div><Button variant="secondary" href={`/admin/editor?entity=${entity}&id=${row.id}`}>Edit</Button></article>)}
    <div className={styles.row}><Button variant="secondary" disabled={!offset} onClick={()=>setOffset(n=>Math.max(0,n-30))}>Sebelumnya</Button><Button variant="secondary" disabled={(state.data?.length??0)<30} onClick={()=>setOffset(n=>n+30)}>Berikutnya</Button></div>
  </Page>
}
export default function ContentPage(){return <RequireAuth staffOnly>{()=> <Content/>}</RequireAuth>}
