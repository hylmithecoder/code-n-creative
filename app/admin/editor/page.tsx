'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import { RequireAuth } from '@/components/RequireAuth'
import { Page, PageHeader } from '@/components/Page'
import { Field } from '@/components/Field'
import { Button } from '@/components/Button'
import { Alert } from '@/components/Alert'
import { LoadingState } from '@/components/States'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CodePreview } from '@/components/CodePreview'
import { SandboxRunner } from '@/components/SandboxRunner'
import { realtime } from '@/lib/realtime/client'
import { emptyCode, exerciseInput, fileLabel, pathInput, RUNTIME_FILES, RUNTIME_LABELS, sessionInput, type CodeLanguage, type CodeRuntime, type ContentEntity, type ContentRow, type CodeFiles } from '@/lib/learning'
import styles from '@/components/learning.module.css'
import { MarkdownContent } from '@/components/MarkdownContent'
const Editor=dynamic(()=>import('@/components/CodeEditor'),{ssr:false})
type Question={prompt:string;options:string[];correct:number}
function ReadingEditor({sessionId}:{sessionId:string}){
  const [content,setContent]=useState(''),[openDays,setOpenDays]=useState(3),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState<{type:'success'|'error';text:string}|null>(null)
  useEffect(()=>{let live=true;realtime.request('session.reading.get',{sessionId}).then(r=>{if(!live)return;setContent(r?.content??'');setOpenDays(r?.open_days??3);setLoaded(true)}).catch(e=>live&&setStatus({type:'error',text:e instanceof Error?e.message:String(e)}));return()=>{live=false}},[sessionId])
  async function save(){setBusy(true);setStatus(null);try{await realtime.request('session.reading.set',{sessionId,content,openDays});setStatus({type:'success',text:'Bacaan tersimpan.'})}catch(e){setStatus({type:'error',text:e instanceof Error?e.message:String(e)})}finally{setBusy(false)}}
  if(!loaded&&!status)return <LoadingState/>
  return <section className={`${styles.box} ${styles.stack}`}>
    <h3>Bacaan pra-pertemuan</h3>
    <p className={styles.muted}>Peserta bisa membaca materi ini mulai H-{openDays} sebelum sesi. Kosongkan untuk menyembunyikan.</p>
    {status&&<Alert type={status.type}>{status.text}</Alert>}
    <Field label="Dibuka berapa hari sebelum sesi" inputProps={{type:'number',min:0,max:30,value:openDays,onChange:e=>setOpenDays(Math.max(0,Math.min(30,Number(e.target.value)||0)))}}/>
    <Field label="Isi bacaan (Markdown)" multiline textareaProps={{rows:8,value:content,onChange:e=>setContent(e.target.value)}}/>
    <details className={styles.markdown}><summary>Preview bacaan</summary><MarkdownContent>{content}</MarkdownContent></details>
    <div className={styles.row}><Button disabled={busy} onClick={()=>void save()}>{busy?'Menyimpan…':'Simpan bacaan'}</Button></div>
  </section>
}
function localDate(value:unknown){if(!value)return '';const d=new Date(String(value));return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function ContentEditor(){
  const params=useSearchParams(),router=useRouter()
  const entity=(['path','schedule','exercise'].includes(params.get('entity')??'')?params.get('entity'):'exercise') as ContentEntity
  const id=params.get('id')
  const [data,setData]=useState<Record<string,unknown>|null>(null)
  const [paths,setPaths]=useState<ContentRow[]>([]),[sessions,setSessions]=useState<ContentRow[]>([])
  const [version,setVersion]=useState(1),[error,setError]=useState(''),[busy,setBusy]=useState(false),[remove,setRemove]=useState(false)
  const [language,setLanguage]=useState<CodeLanguage>('html')
  const request=useRef({key:'',id:''})
  useEffect(()=>{
    let live=true
    Promise.all([realtime.request('content.list',{entity:'path',limit:100}),realtime.request('content.list',{entity:'schedule',limit:100}),id?realtime.request('content.get',{entity,id}):Promise.resolve(null)]).then(([p,s,row])=>{
      if(!live)return;setPaths(p);setSessions(s)
      if(row){setVersion(row.version);const schema=entity==='exercise'?exerciseInput:entity==='path'?pathInput:sessionInput;setData(Object.fromEntries(Object.entries(row).filter(([k])=>k in schema.shape)))}
      else setData(entity==='exercise'?{session_id:params.get('session')??'',title:'',instructions:'',exercise_type:'coding',due_at:null,opens_at:null,pass_score:70,questions_per_attempt:null,material:'',coding_mode:'guided',runtime:'web',starter_code:emptyCode,checklist:[],counts_for_certificate:false,is_published:false,archived:false,questions:[{prompt:'',options:['',''],correct:0}]}:entity==='path'?{title:'',slug:'',description:'',min_exercises_for_certificate:5,min_attendance_for_certificate:0,certificate_template:{},is_active:true}:{title:'',path_id:null,starts_at:'',ends_at:null,location:'',description:'',archived:false})
    }).catch(e=>setError(e.message));return()=>{live=false}
  },[entity,id,params])
  const patch=(key:string,value:unknown)=>setData(old=>({...old,[key]:value}))
  async function save(action:'create'|'update'|'delete',override?:Record<string,unknown>){
    if(!data)return;setBusy(true);setError('')
    try{
      const input={...data,...override};if(entity==='exercise'&&input.exercise_type!=='quiz')input.questions=[]
      const key=JSON.stringify({action,input,version});if(request.current.key!==key)request.current={key,id:crypto.randomUUID()}
      const row=await realtime.request('content.mutate',{entity,action,id:id??undefined,version:id?version:undefined,data:input,requestId:request.current.id})
      if(action==='delete'){router.push(entity==='path'?'/admin/path':'/admin/jadwal');return}
      if(!id){router.replace(`/admin/editor?entity=${entity}&id=${row.id}`)}else{setVersion(row.version);setData(input)}
    }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan.')}
    finally{setBusy(false)}
  }
  if(!data)return <Page>{error?<Alert type="error">{error}</Alert>:<LoadingState/>}</Page>
  function text(key:string,label:string,multiline=false){return <Field key={key} label={label} multiline={multiline} {...(multiline?{textareaProps:{rows:5,value:String(data![key]??''),onChange:(e:React.ChangeEvent<HTMLTextAreaElement>)=>patch(key,e.target.value)}}:{inputProps:{value:String(data![key]??''),onChange:(e:React.ChangeEvent<HTMLInputElement>)=>patch(key,e.target.value)}})}/>}
  function date(key:string,label:string){return <Field key={key} label={label} optional inputProps={{type:'datetime-local',value:localDate(data![key]),onChange:e=>patch(key,e.target.value?new Date(e.target.value).toISOString():null)}}/>}
  const questions=(data.questions??[]) as Question[]
  const code=(data.starter_code??emptyCode) as CodeFiles
  const runtime=(data.runtime??'web') as CodeRuntime
  const files=RUNTIME_FILES[runtime]
  const active=files.includes(language)?language:files[0]
  const changeQuestion=(i:number,next:Partial<Question>)=>patch('questions',questions.map((q,j)=>j===i?{...q,...next}:q))
  return <Page>
    <Button href={entity==='path'?'/admin/path':'/admin/jadwal'} variant="ghost">Kembali</Button>
    <PageHeader kicker="panitia" title={`${id?'Edit':'Buat'} ${entity==='schedule'?'jadwal':entity==='path'?'path':'latihan'}`} description={id?`Versi ${version}. Simpan perubahan sebelum meninggalkan halaman.`:'Konten latihan baru disimpan sebagai draft.'}/>
    {error&&<Alert type="error">{error}</Alert>}
    <form className={styles.stack} onSubmit={e=>{e.preventDefault();void save(id?'update':'create')}}>
      {text('title','Judul')}
      {entity==='path'&&<>{text('slug','Slug')}{text('description','Deskripsi',true)}<div className={styles.grid}><Field label="Jumlah latihan untuk sertifikat" inputProps={{type:'number',min:1,value:Number(data.min_exercises_for_certificate),onChange:e=>patch('min_exercises_for_certificate',Number(e.target.value))}}/><Field label="Minimal kehadiran sesi untuk sertifikat" inputProps={{type:'number',min:0,value:Number(data.min_attendance_for_certificate??0),onChange:e=>patch('min_attendance_for_certificate',Number(e.target.value))}}/></div><label className={styles.check}><input type="checkbox" checked={Boolean(data.is_active)} onChange={e=>patch('is_active',e.target.checked)}/>Path aktif</label></>}
      {entity==='schedule'&&<><Field label="Path" options={[{value:'',label:'Semua path'},...paths.map(p=>({value:p.id,label:String(p.title)}))]} selectProps={{value:String(data.path_id??''),onChange:e=>patch('path_id',e.target.value||null)}}/><div className={styles.grid}>{date('starts_at','Mulai')}{date('ends_at','Selesai')}</div>{text('location','Lokasi / tautan meeting')}{text('description','Deskripsi',true)}</>}
      {entity==='exercise'&&<>
        <div className={styles.grid}><Field label="Jadwal" options={[{value:'',label:'Pilih jadwal'},...sessions.map(s=>({value:s.id,label:String(s.title)}))]} selectProps={{value:String(data.session_id),onChange:e=>patch('session_id',e.target.value)}}/>
        <Field label="Tipe latihan" options={[{value:'quiz',label:'Kuis pilihan ganda'},{value:'guided',label:'Coding terbimbing'},{value:'debugging',label:'Perbaiki kode'},{value:'project',label:'Mini proyek'},{value:'submission',label:'Tugas teks / tautan'}]} selectProps={{value:data.exercise_type==='coding'?String(data.coding_mode):String(data.exercise_type),onChange:e=>{const value=e.target.value;patch('exercise_type',['guided','debugging','project'].includes(value)?'coding':value);if(['guided','debugging','project'].includes(value))patch('coding_mode',value)}}}/></div>
        {text('instructions','Instruksi',true)}
        <div className={styles.grid}>{date('opens_at','Bisa diakses mulai (kosong = langsung)')}{date('due_at','Tenggat')}</div>
        <label className={styles.check}><input type="checkbox" checked={Boolean(data.counts_for_certificate)} onChange={e=>patch('counts_for_certificate',e.target.checked)}/>Hitung kelulusan untuk sertifikat</label>
        {text('material','Materi belajar (Markdown)',true)}
        <details className={styles.markdown}><summary>Preview materi</summary><MarkdownContent>{String(data.material)}</MarkdownContent></details>
        <Field label="Target latihan (satu per baris)" multiline textareaProps={{rows:4,value:(data.checklist as string[]).join('\n'),onChange:e=>patch('checklist',e.target.value.split('\n'))}}/>
        {data.exercise_type==='coding'&&<>
          <Field label="Bahasa / runtime" options={(Object.keys(RUNTIME_LABELS) as CodeRuntime[]).map(r=>({value:r,label:RUNTIME_LABELS[r]}))} selectProps={{value:runtime,onChange:e=>{const next=e.target.value as CodeRuntime;patch('runtime',next);setLanguage(RUNTIME_FILES[next][0])}}}/>
          {runtime!=='web'&&<p className={styles.muted}>Kode peserta dijalankan di VM sandbox pribadi (PHP 8.5, MySQL 8.4, tanpa internet). {runtime==='php'?'setup.sql opsional dan dijalankan sebelum index.php; PHP terhubung ke MySQL lewat getenv(\'DB_HOST\'), DB_NAME, DB_USER, DB_PASS.':'Setiap peserta punya database MySQL sendiri.'}</p>}
          <h3>Kode awal</h3><div className={styles.row}>{files.map(l=><Button key={l} variant={active===l?'primary':'ghost'} onClick={()=>setLanguage(l)}>{fileLabel(l,runtime)}</Button>)}</div>
          <div className={styles.grid}><Editor language={active} value={code[active]??''} onChange={v=>patch('starter_code',{...code,[active]:v})}/>{runtime==='web'?<CodePreview code={code}/>:<SandboxRunner runtime={runtime} code={code}/>}</div>
        </>}
        {data.exercise_type==='quiz'&&<>
          <div className={styles.grid}><Field label="Nilai lulus" inputProps={{type:'number',min:0,max:100,value:Number(data.pass_score),onChange:e=>patch('pass_score',Number(e.target.value))}}/><Field label="Soal per peserta (kosong = semua)" inputProps={{type:'number',min:1,max:questions.length,value:(data.questions_per_attempt as number)??'',onChange:e=>patch('questions_per_attempt',e.target.value?Number(e.target.value):null)}}/></div>
          {questions.map((q,i)=><section key={i} className={`${styles.box} ${styles.stack}`}><div className={styles.row}><h3>Soal {i+1}</h3><Button variant="danger" onClick={()=>patch('questions',questions.filter((_,j)=>j!==i))}>Hapus soal</Button></div><Field label="Pertanyaan" multiline textareaProps={{value:q.prompt,onChange:e=>changeQuestion(i,{prompt:e.target.value})}}/>{q.options.map((o,j)=><div className={styles.row} key={j}><input aria-label={`Jawaban benar pilihan ${j+1}`} type="radio" name={`question-${i}`} checked={q.correct===j} onChange={()=>changeQuestion(i,{correct:j})}/><Field label={`Pilihan ${j+1}`} inputProps={{value:o,onChange:e=>changeQuestion(i,{options:q.options.map((v,k)=>k===j?e.target.value:v)})}}/>{q.options.length>2&&<Button variant="ghost" onClick={()=>changeQuestion(i,{options:q.options.filter((_,k)=>k!==j),correct:q.correct===j?0:q.correct>j?q.correct-1:q.correct})}>Hapus pilihan</Button>}</div>)}{q.options.length<6&&<Button variant="secondary" onClick={()=>changeQuestion(i,{options:[...q.options,'']})}>Tambah pilihan</Button>}</section>)}
          <Button variant="secondary" onClick={()=>patch('questions',[...questions,{prompt:'',options:['',''],correct:0}])}>Tambah soal</Button>
        </>}
      </>}
      <div className={styles.row}><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button>
        {entity==='exercise'&&id&&<Button variant="secondary" disabled={busy} onClick={()=>void save('update',{is_published:!data.is_published})}>{data.is_published?'Sembunyikan':'Terbitkan'}</Button>}
        {entity!=='path'&&id&&<Button variant="secondary" disabled={busy} onClick={()=>void save('update',{archived:!data.archived})}>{data.archived?'Pulihkan arsip':'Arsipkan'}</Button>}
        {id&&<Button variant="danger" disabled={busy} onClick={()=>setRemove(true)}>Hapus</Button>}
      </div>
    </form>
    {entity==='schedule'&&id&&<ReadingEditor sessionId={id}/>}
    {entity==='schedule'&&!id&&<p className={styles.muted}>Simpan jadwal dulu untuk menambahkan bacaan pra-pertemuan.</p>}
    <ConfirmDialog open={remove} title="Hapus konten?" message="Hanya konten tanpa referensi atau aktivitas peserta yang bisa dihapus. Gunakan arsip untuk konten yang sudah digunakan." onCancel={()=>setRemove(false)} onConfirm={()=>{setRemove(false);void save('delete')}}/>
  </Page>
}
export default function EditorPage(){return <RequireAuth staffOnly>{()=> <Suspense fallback={<LoadingState/>}><ContentEditor/></Suspense>}</RequireAuth>}
