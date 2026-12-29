import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { compileFunction } from 'node:vm'
import { randomUUID } from 'node:crypto'
import ts from 'typescript'

const require = createRequire(import.meta.url)
function load(name, imports = {}) {
  const src = fs.readFileSync(new URL('../lib/' + name + '.ts', import.meta.url), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const out = {}
  compileFunction(js,['exports','require'])(out, key => imports[key] ?? require(key))
  return out
}
const catalog = load('firm-offers')
const { submitFirmLead, parseLead } = load('firm-leads', { './firm-offers': catalog })
const host = 'firms.nestedobjects.com'
const env = {
  FIRM_INTAKE_TOKEN: 'd'.repeat(64), FIRM_INTAKE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  FIRM_INTAKE_PUBLISHABLE_KEY: 'sb_publishable_fixture', VERCEL_ENV: 'production',
}
const data = { id: randomUUID(), email: 'team@example.test', company: ' Test Co  ', interest: 'listing', offer: 'basic', area: 'Example', scope: 'Field visits', route: '' }
const request = (obj = data, headers = {}) => new Request('https://' + host + '/api/firm-inquiries', {
  method:'POST', headers:{ origin:'https://' + host, host, 'content-type':'application/json', 'x-vercel-forwarded-for':'192.0.2.1', ...headers },
  body:JSON.stringify(obj),
})
test('six selections reach only the intended function, without IP, pricing, status or user identity claims', async () => {
  for(const [interest,offer] of [['listing','basic'],['listing','featured'],['coverage','monthly'],['coverage','pilot'],['coverage','campaign'],['partnership','partnership']]){
    let calls=0
    const res=await submitFirmLead(request({...data,interest,offer}),env,async(url,init)=>{
      calls++
      assert.equal(url,env.FIRM_INTAKE_SUPABASE_URL+'/rest/v1/rpc/submit_firm_inquiry')
      assert.equal(init.headers['x-firm-intake'],env.FIRM_INTAKE_TOKEN)
      assert.equal(init.redirect,'error')
      assert.equal(init.cache,'no-store')
      const {p_id,p_source,p_lead}=JSON.parse(init.body)
      assert.equal(p_id,data.id)
      assert.match(p_source,/^[a-f0-9]{64}$/)
      assert.ok(!init.body.includes('192.0.2.1'))
      assert.equal(p_lead.offer,offer)
      assert.equal(p_lead.company,'Test Co')
      return Response.json('received')
    })
    assert.equal(calls,1)
    assert.equal(res.status,201)
    assert.deepEqual(await res.json(),{received:true})
  }
})
test('rejects missing, mismatched, tampered, control and oversized fields',()=>{
  assert.ok(parseLead({...data,company:'Test 🏠'}))
  for(const bad of [{company:'Test \ud800'},{email:''},{email:'a@b'},{company:' '},{scope:'a\nb'},{offer:'pilot'},{area:'x'.repeat(141)},{interest:'other'},{interest:'partnership'},{id:'invalid'},{status:'paid'},{price:499},{route:123},{email:'f@a.example\r\n'}])
    assert.equal(parseLead({...data,...bad}),null)
})
test('blocks unconfigured, cross-site, untrusted and oversized submissions before storage',async()=>{
  let calls=0
  for(const [req,config,code] of [
    [request(),{},503],[request(),{...env,VERCEL_ENV:'development'},503],
    [request(),{...env,FIRM_INTAKE_PUBLISHABLE_KEY:'wrong'},503],
    [request(),{...env,FIRM_INTAKE_SUPABASE_URL:'https://external.example'},503],
    [request(data,{origin:'https://wrong.example'}),env,403],[request(data,{'content-type':'text/plain'}),env,415],
    [request(data,{'x-vercel-forwarded-for':'invalid'}),env,503],[request(data,{'content-length':'8193'}),env,413],
    [request({...data,company:'x'.repeat(8300)}),env,400],
  ]) assert.equal((await submitFirmLead(req,config,()=>{calls++})).status,code)
  assert.equal(calls,0)
})
test('a confirmation requires explicit database acknowledgement, without leaking details',async()=>{
  for(const [value,code] of [['invalid',400],['conflict',409],['limited',429],['unavailable',503],['unexpected',503],[null,503]]) {
    const res=await submitFirmLead(request(),env,async()=>Response.json(value))
    assert.equal(res.status,code)
    assert.deepEqual(await res.json(),{received:false})
  }
  for(const send of [async()=>{throw Error('timeout')},async()=>new Response('unavailable',{status:500}),async()=>new Response('invalid json')])
    assert.equal((await submitFirmLead(request(),env,send)).status,503)
})
test('preview accepts synthetic addresses only and rejects unrelated hosts',async()=>{
  const config={...env,VERCEL_ENV:'preview',VERCEL_URL:'example.vercel.app'}
  const headers={origin:'https://example.vercel.app',host:config.VERCEL_URL}
  const store=async()=>Response.json('received')
  assert.equal((await submitFirmLead(request(),config,store)).status,403)
  assert.equal((await submitFirmLead(request({...data,email:'team@example.org'},headers),config,store)).status,400)
  assert.equal((await submitFirmLead(request(data,headers),config,store)).status,201)
})
