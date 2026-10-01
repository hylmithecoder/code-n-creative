import { test, expect, type Page } from '@playwright/test'

const userId='22222222-2222-4222-8222-222222222222'
const exerciseId='44444444-4444-4444-8444-444444444444'
const sessionId='55555555-5555-4555-8555-555555555555'
async function setup(page:Page,role='participant'){
  const user={id:userId,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}
  const profile={...user,full_name:'Peserta Fixture',nim:'2205181001',role,must_change_password:false}
  const jwt=`${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:userId,exp:4102444800,role:'authenticated'})).toString('base64url')}.fixture`
  const session={access_token:jwt,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user}
  const ref=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]
  await page.context().addCookies([{name:`sb-${ref}-auth-token`,value:`base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`,domain:'127.0.0.1',path:'/'}])
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.pathname==='/rest/v1/profiles')return route.fulfill({json:route.request().headers().accept?.includes('vnd.pgrst.object')?profile:[profile]})
    if(url.pathname.startsWith('/auth/v1/'))return route.fulfill({json:url.pathname.endsWith('/user')?user:session})
    if(url.origin==='http://127.0.0.1:4178')return route.continue()
    return route.abort()
  })
  const exercise={id:exerciseId,session_id:sessionId,title:'Belajar coding',instructions:'Buat halaman sederhana.',exercise_type:'coding',version:1,bank_version:1,archived:false,is_published:true,opens_at:null,due_at:null,pass_score:70,questions_per_attempt:null,material:'## Materi HTML\nGunakan judul yang jelas.',coding_mode:'guided',starter_code:{html:'<h1>Halo</h1>',css:'h1 { color: blue; }',js:'console.log("siap")'},checklist:['Judul terlihat'],counts_for_certificate:false,session:{title:'Pemanasan',starts_at:'2026-10-10T10:00:00Z'}}
  let draft:{code:typeof exercise.starter_code;version:number}|null=null
  let submission:Record<string,unknown>|null=null
  let conflict=false
  const mutations:unknown[]=[]
  await page.routeWebSocket('**/ws',socket=>socket.onMessage(raw=>{
    const msg=JSON.parse(String(raw))
    if(msg.t==='auth'){socket.send(JSON.stringify({t:'ready',userId}));return}
    if(msg.t!=='req')return
    let data:unknown=null
    if(msg.op==='exercise.detail')data={exercise,submission,questions:[]}
    else if(msg.op==='coding.draft')data=draft
    else if(msg.op==='coding.save'||msg.op==='coding.submit'){
      if(conflict||msg.args.version!==(draft?.version??0)){socket.send(JSON.stringify({t:'res',id:msg.id,ok:false,error:'Konflik draft. Muat ulang.'}));return}
      draft={code:msg.args.code,version:(draft?.version??0)+1};data=draft
      if(msg.op==='coding.submit'){submission={id:'submission',code:msg.args.code,status:'submitted'};socket.send(JSON.stringify({t:'change',table:'submissions'}))}
    }
    else if(msg.op==='content.get')data={...exercise,questions:[]}
    else if(msg.op==='content.list')data=msg.args.entity==='schedule'?[{id:sessionId,title:'Pemanasan',version:1}]:[]
    else if(msg.op==='content.mutate'){mutations.push(msg.args);data={...exercise,...msg.args.data,version:2}}
    socket.send(JSON.stringify({t:'res',id:msg.id,ok:true,data}))
  }))
  return {draft:()=>draft,submission:()=>submission,conflict:()=>{conflict=true},mutations}
}
test('coding editor autosaves, restores and submits; preview executes in isolated frame',async({page})=>{
  const fixture=await setup(page)
  await page.goto(`/latihan?id=${exerciseId}`)
  const editor=page.locator('.cm-content')
  await expect(editor).toContainText('Halo')
  await editor.fill('<h1>Hasil saya</h1>')
  await expect.poll(()=>fixture.draft()?.code.html).toContain('Hasil saya')
  await page.getByRole('button',{name:'Jalankan',exact:true}).click()
  const frame=page.frameLocator('iframe')
  await expect(frame.locator('h1')).toHaveText('Hasil saya')
  await expect(page.getByLabel('Console')).toContainText('siap')
  expect(await page.locator('iframe').getAttribute('sandbox')).toBe('allow-scripts')
  const isolated=await page.frames().find(f=>f!==page.mainFrame())!.evaluate(()=>{try{void parent.document.body;return false}catch{return true}})
  expect(isolated).toBe(true)
  await page.reload()
  await expect(editor).toContainText('Hasil saya')
  await page.getByRole('button',{name:'Kumpulkan',exact:true}).click()
  await expect.poll(()=>fixture.submission()?.status).toBe('submitted')
})
test('conflicting draft is visible and never silently overwritten',async({page})=>{
  const fixture=await setup(page)
  await page.goto(`/latihan?id=${exerciseId}`)
  await expect(page.locator('.cm-content')).toBeVisible()
  fixture.conflict()
  await page.locator('.cm-content').fill('<h1>Lokal</h1>')
  await expect(page.getByText('Konflik draft. Muat ulang.',{exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Kumpulkan',exact:true})).toBeDisabled()
  expect(fixture.draft()).toBeNull()
})
test('admin can edit content and choose coding modes on a mobile screen',async({page})=>{
  const fixture=await setup(page,'admin')
  await page.setViewportSize({width:390,height:844})
  await page.goto(`/admin/editor?entity=exercise&id=${exerciseId}`)
  await page.getByLabel('Judul',{exact:true}).fill('Latihan diperbarui')
  await page.getByLabel('Tipe latihan',{exact:true}).selectOption('debugging')
  await page.getByRole('button',{name:'Simpan',exact:true}).click()
  await expect.poll(()=>fixture.mutations.length).toBe(1)
  expect(JSON.stringify(fixture.mutations)).toContain('debugging')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
})
