import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { handleMcp } from '../server/mcp'
import { RealtimeHub } from '../server/realtime/hub'
import { tokenHash } from '../server/learning'

// Transport integration with a local PostgREST-shaped fixture. Database behavior
// is tested separately against PostgreSQL in learning-db.test.ts.
const secret=`mcpat_${'a'.repeat(64)}`
const token={id:crypto.randomUUID(),user_id:crypto.randomUUID(),client_id:crypto.randomUUID() as string|null,scopes:['content','review','progress'],expires_at:'2099-01-01T00:00:00Z',revoked_at:null as string|null}
let role='admin'
const rows:Record<string,unknown>[]=[]
let rpcCalls=0
const original={url:process.env.NEXT_PUBLIC_SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY,mcp:process.env.MCP_PUBLIC_URL}
let fixture:ReturnType<typeof Bun.serve>,endpoint:ReturnType<typeof Bun.serve>,client:Client
beforeAll(async()=>{
  fixture=Bun.serve({hostname:'127.0.0.1',port:0,async fetch(req){
    const url=new URL(req.url)
    if(url.pathname.endsWith('/rpc/camp_content_mutate')){
      rpcCalls++
      const a=await req.json()
      if(a.p_action==='create'){const row={id:crypto.randomUUID(),version:1,...a.p_data};rows.push(row);return Response.json(row)}
      const index=rows.findIndex(r=>r.id===a.p_id)
      if(index<0)return Response.json({message:'Not found'},{status:404})
      if(a.p_action==='delete'){rows.splice(index,1);return Response.json({id:a.p_id,deleted:true})}
      rows[index]={...rows[index],...a.p_data,version:Number(rows[index].version)+1};return Response.json(rows[index])
    }
    let result:unknown[]=[]
    if(url.pathname.endsWith('/mcp_tokens'))result=url.searchParams.get('token_hash')&&url.searchParams.get('token_hash')!==`eq.${tokenHash(secret)}`?[]:[token]
    else if(url.pathname.endsWith('/profiles'))result=[{role}]
    else if(url.pathname.endsWith('/learning_paths'))result=url.searchParams.has('id')?rows.filter(r=>`eq.${r.id}`===url.searchParams.get('id')):rows
    else return Response.json({message:'Unexpected fixture query'},{status:400})
    return Response.json(req.headers.get('accept')?.includes('vnd.pgrst.object')?result[0]??null:result)
  }})
  process.env.NEXT_PUBLIC_SUPABASE_URL=fixture.url.origin
  process.env.SUPABASE_SERVICE_ROLE_KEY='local-fixture-only'
  process.env.MCP_PUBLIC_URL='https://camp.example/mcp'
  endpoint=Bun.serve({hostname:'127.0.0.1',port:0,fetch:req=>handleMcp(req,new RealtimeHub())})
  client=new Client({name:'integration-test',version:'1.0.0'})
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp',endpoint.url),{requestInit:{headers:{Authorization:`Bearer ${secret}`}}}))
})
afterAll(async()=>{
  await client?.close();await endpoint?.stop(true);await fixture?.stop(true)
  for(const [key,value] of Object.entries({NEXT_PUBLIC_SUPABASE_URL:original.url,SUPABASE_SERVICE_ROLE_KEY:original.key,MCP_PUBLIC_URL:original.mcp}))if(value===undefined)delete process.env[key];else process.env[key]=value
})
test('official MCP client initializes, discovers and performs content CRUD',async()=>{
  const names=(await client.listTools()).tools.map(t=>t.name)
  expect(names).toContain('exercise_create');expect(names).toContain('quiz_question_delete');expect(names).toContain('review_set')
  const created=await client.callTool({name:'path_create',arguments:{requestId:crypto.randomUUID(),data:{title:'MCP path',slug:'mcp',description:'',min_exercises_for_certificate:1}}})
  expect(created.isError).not.toBe(true)
  const listed=await client.callTool({name:'path_list',arguments:{}})
  expect(JSON.stringify(listed)).toContain('MCP path')
  const row=rows[0]
  expect((await client.callTool({name:'path_update',arguments:{id:row.id,version:1,requestId:crypto.randomUUID(),data:{title:'Edited',slug:'mcp',description:'',min_exercises_for_certificate:1}}})).isError).not.toBe(true)
  expect((await client.callTool({name:'path_delete',arguments:{id:row.id,version:2,requestId:crypto.randomUUID()}})).isError).not.toBe(true)
  expect(rows.length).toBe(0);expect(rpcCalls).toBe(3)
})
test('invalid inputs never reach mutation backend',async()=>{
  const count=rpcCalls
  const response=await client.callTool({name:'path_create',arguments:{requestId:crypto.randomUUID(),data:{title:'',slug:'invalid space',description:'',min_exercises_for_certificate:0}}})
  expect(response.isError).toBe(true);expect(rpcCalls).toBe(count)
})
test('token, expiry, revocation, current role and OAuth client are enforced',async()=>{
  const request=(auth=secret)=>fetch(new URL('/mcp',endpoint.url),{method:'POST',headers:{Authorization:`Bearer ${auth}`},body:'{}'})
  const missing=await request('invalid')
  expect(missing.status).toBe(401)
  expect(missing.headers.get('www-authenticate')).toContain('resource_metadata="https://camp.example/.well-known/oauth-protected-resource/mcp"')
  expect((await request(`camp_${'a'.repeat(64)}`)).status).toBe(401)
  token.client_id=null;expect((await request()).status).toBe(401);token.client_id=crypto.randomUUID()
  token.revoked_at=new Date().toISOString();expect((await request()).status).toBe(401);token.revoked_at=null
  token.expires_at='2000-01-01T00:00:00Z';expect((await request()).status).toBe(401);token.expires_at='2099-01-01T00:00:00Z'
  role='participant';expect((await request()).status).toBe(403);role='admin'
})
test('scope-restricted tokens cannot discover or invoke content tools',async()=>{
  token.scopes=['progress']
  const names=(await client.listTools()).tools.map(t=>t.name)
  expect(names).toEqual(['progress_list'])
  const count=rpcCalls
  expect((await client.callTool({name:'path_delete',arguments:{id:crypto.randomUUID(),version:1,requestId:crypto.randomUUID()}})).isError).toBe(true)
  expect(rpcCalls).toBe(count)
  token.scopes=['content','review','progress']
})
