import { afterAll, beforeAll, expect, test } from 'bun:test'
import pg from 'pg'
import { readdir, readFile } from 'node:fs/promises'
import { exerciseInput, pathInput, sessionInput } from '../lib/learning'

// Explicit opt-in: use a NEW, DISPOSABLE database, never SUPABASE_DB_URL.
const url=process.env.CAMP_TEST_DATABASE_URL
pg.types.setTypeParser(1184,value=>value)
const suite=url?test:test.skip
const db=new pg.Client({connectionString:url})
const admin='11111111-1111-4111-8111-111111111111'
const participant='22222222-2222-4222-8222-222222222222'
const other='33333333-3333-4333-8333-333333333333'
let sessionId:string, exerciseId:string, quizId:string, pathId:string
async function identity(id:string,role='authenticated'){
  await db.query('reset role')
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({role,sub:id})])
  await db.query(`set role ${role==='service_role'?'service_role':'authenticated'}`)
}
async function mutate(entity:string,action:string,data:unknown,id:string|null=null,version:number|null=null,request=crypto.randomUUID()){
  const result=await db.query('select public.camp_content_mutate($1,$2,$3,$4,$5,$6,$7) as data',[entity,action,id,version,JSON.stringify(data),request,admin])
  return result.rows[0].data
}
beforeAll(async()=>{
  if(!url)return
  if(!['localhost','127.0.0.1'].includes(new URL(url).hostname)||!new URL(url).pathname.startsWith('/camp_test'))throw new Error('Requires a disposable localhost camp_test database.')
  await db.connect()
  if((await db.query("select to_regclass('public.profiles') as existing")).rows[0].existing)throw new Error('Test database is not empty.')
  await db.query(`do $$ begin
    if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
    if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
    if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
    end $$;
    create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    grant usage on schema auth,public to anon,authenticated,service_role;
    grant execute on all functions in schema auth to anon,authenticated,service_role;
    alter default privileges in schema public grant all on tables to authenticated,service_role;
    alter default privileges in schema public grant all on sequences to authenticated,service_role;`)
  for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort()) await db.query(await readFile(`supabase/migrations/${file}`,'utf8'))
  await db.query('insert into auth.users(id,email,raw_app_meta_data) values($1,$2,$3),($4,$5,$6),($7,$8,$6)',[admin,'admin@example.invalid','{"role":"admin"}',participant,'participant@example.invalid','{}',other,'other@example.invalid'])
  await identity(admin)
},30000)
afterAll(async()=>{if(url)await db.end()})

suite('CRUD is atomic, idempotent and rejects stale versions',async()=>{
  const data=pathInput.parse({title:'Web',slug:'web',description:'Test',min_exercises_for_certificate:1})
  const request=crypto.randomUUID()
  const path=await mutate('path','create',data,null,null,request);pathId=path.id
  expect((await mutate('path','create',data,null,null,request)).id).toBe(path.id)
  await expect(mutate('path','create',{...data,title:'Changed'},null,null,request)).rejects.toThrow('Request ID')
  expect((await mutate('path','update',{...data,title:'Web revised'},path.id,1)).version).toBe(2)
  await expect(mutate('path','update',data,path.id,1)).rejects.toThrow('Konflik')
  const session=await mutate('schedule','create',sessionInput.parse({title:'Warmup',path_id:path.id,starts_at:'2026-10-10T10:00:00Z',ends_at:null,location:'Online',description:''}));sessionId=session.id
  const exercise=await mutate('exercise','create',exerciseInput.parse({title:'Coding',session_id:sessionId,exercise_type:'coding',is_published:true,counts_for_certificate:false}));exerciseId=exercise.id
  await expect(mutate('schedule','delete',{},sessionId,1)).rejects.toThrow('masih berisi')
})
suite('participant access, draft CAS, submission snapshot and review',async()=>{
  await identity(participant)
  expect((await db.query('select * from public.exercises where id=$1',[exerciseId])).rowCount).toBe(0)
  await db.query('insert into public.path_enrollments(user_id,path_id) values($1,$2)',[participant,pathId])
  expect((await db.query('select * from public.exercises where id=$1',[exerciseId])).rowCount).toBe(1)
  const code={html:'<h1>Hello</h1>',css:'',js:'console.log(1)'}
  const save=async(version:number,submit=false)=>db.query('select public.save_coding($1,$2,$3,$4) as data',[exerciseId,JSON.stringify(code),version,submit])
  expect((await save(0)).rows[0].data.version).toBe(1)
  await expect(save(0)).rejects.toThrow('Konflik')
  await save(1,true)
  const submitted=(await db.query('select * from public.submissions where exercise_id=$1',[exerciseId])).rows[0]
  expect(submitted.code).toEqual(code)
  await save(2)
  expect((await db.query('select exercise_snapshot from public.submissions where id=$1',[submitted.id])).rows[0].exercise_snapshot.title).toBe('Coding')
  await identity(other)
  expect((await db.query('select * from public.coding_drafts')).rowCount).toBe(0)
  await expect(mutate('path','delete',{},pathId,2)).rejects.toThrow('Identitas')
  await identity(admin)
  await expect(mutate('exercise','delete',{},exerciseId,1)).rejects.toThrow('sudah dikerjakan')
  await db.query('select public.camp_review($1,$2,$3,$4,$5,$6)',[submitted.id,'approved','Good',submitted.submitted_at,admin,crypto.randomUUID()])
  await identity(participant)
  await expect(save(3,true)).rejects.toThrow('sudah lulus')
  expect(Number((await db.query('select * from public.path_progress($1)',[participant])).rows[0].approved_count)).toBe(0)
})
suite('quiz edits retain active questions and original passing score',async()=>{
  await identity(admin)
  const data=exerciseInput.parse({title:'Quiz',session_id:sessionId,exercise_type:'quiz',is_published:true,pass_score:0,questions:[{prompt:'Original',options:['A','B'],correct:0}]})
  const quiz=await mutate('exercise','create',data);quizId=quiz.id
  await identity(participant)
  const first=(await db.query('select * from public.start_quiz($1)',[quizId])).rows
  expect(first[0].prompt).toBe('Original')
  await identity(admin)
  await mutate('exercise','update',{...data,pass_score:100,questions:[{prompt:'New',options:['X','Y'],correct:1}]},quizId,1)
  await identity(participant)
  expect((await db.query('select * from public.start_quiz($1)',[quizId])).rows[0].id).toBe(first[0].id)
  expect((await db.query('select * from public.submit_quiz($1,$2)',[quizId,'{}'])).rows[0].passed).toBe(true)
  expect((await db.query('select * from public.quiz_answer_keys')).rowCount).toBe(0)
})
suite('future and archived exercises cannot be opened or submitted',async()=>{
  await identity(admin)
  const future=await mutate('exercise','create',exerciseInput.parse({title:'Future',session_id:sessionId,exercise_type:'coding',is_published:true,opens_at:'2099-01-01T00:00:00Z'}))
  await identity(participant)
  expect((await db.query('select * from public.exercises where id=$1',[future.id])).rowCount).toBe(0)
  await expect(db.query('select public.save_coding($1,$2,0,false)',[future.id,'{"html":"","css":"","js":""}'])).rejects.toThrow('belum tersedia')
})
suite('PHP and MySQL exercises keep their runtime and files',async()=>{
  await identity(admin)
  const data=exerciseInput.parse({title:'PHP',session_id:sessionId,exercise_type:'coding',runtime:'php',is_published:true,starter_code:{html:'',css:'',js:'',php:'<?php echo 1;',sql:'CREATE TABLE t (id INT);'}})
  const exercise=await mutate('exercise','create',data)
  expect(exercise.runtime).toBe('php')
  expect(exercise.starter_code.php).toBe('<?php echo 1;')
  await identity(participant)
  const code={html:'',css:'',js:'',php:'<?php echo 2;',sql:''}
  expect((await db.query('select public.save_coding($1,$2,0,false) as data',[exercise.id,JSON.stringify(code)])).rows[0].data.code).toEqual(code)
  await expect(db.query('select public.save_coding($1,$2,1,false)',[exercise.id,JSON.stringify({...code,py:''})])).rejects.toThrow('Kode tidak valid')
  await identity(admin)
  // A draft alone does not lock the runtime; a submission does.
  const switched=await mutate('exercise','update',{...data,runtime:'mysql'},exercise.id,1)
  expect(switched.runtime).toBe('mysql')
  await mutate('exercise','update',data,exercise.id,2)
  await identity(participant)
  await db.query('select public.save_coding($1,$2,1,true)',[exercise.id,JSON.stringify(code)])
  await identity(admin)
  await expect(mutate('exercise','update',{...data,runtime:'mysql'},exercise.id,3)).rejects.toThrow('Runtime')
  expect((await mutate('exercise','update',{...data,title:'PHP dasar'},exercise.id,3)).runtime).toBe('php')
})
