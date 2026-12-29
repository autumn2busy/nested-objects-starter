import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const cache = new Map()
function load(file, imports = {}, env = {}) {
  if (!cache.has(file)) cache.set(file, ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)
  const exports = {}
  vm.runInNewContext(cache.get(file), {
    exports, require: name => { assert.ok(name in imports, 'Unexpected module ' + name); return imports[name] },
    Response, URL, process: { env },
  })
  return exports
}

const pointer = { eventId: 'event:12345678901', anonymousId: 'anon:11111111111' }
const now = Date.now()
const ago = minutes => new Date(now - minutes * 60_000).toISOString()
const origin = 'https://members.example.invalid'
const events = load('../lib/conversion-events.ts')
const referral = load('../../../packages/acquisition-attribution.ts')
const verification = load('../lib/verification-traffic.ts')
const funnel = load('../lib/conversion-funnel.ts', {
  './plan-config': load('../lib/plan-config.ts'), './verification-traffic': verification,
  './pricing-handoff-report': load('../lib/pricing-handoff-report.ts'),
})

function fixture({ user = { sub: 'one' }, env = {}, limited = false, unavailable = false } = {}) {
  const start = {
    id: 'start1', client_event_id: pointer.eventId, event_name: 'signup_started', member_uid: null,
    member_email: null, anonymous_id: pointer.anonymousId, session_id: 'session:1', created_at: ago(4),
    occurred_at: ago(4), event_data: { first_referrer: 'youtube', landing_page: '/start' },
  }
  const signup = {
    id: 'creation', client_event_id: 'outseta-signup:one', event_name: 'signup_completed',
    member_uid: 'one', anonymous_id: null, source: 'outseta', source_page: 'outseta_webhook',
    plan_name: 'Free', occurred_at: ago(2), event_data: {},
  }
  const rows = [start, signup]
  const db = { from: table => {
    assert.equal(table, 'conversion_events')
    let matches = rows
    return {
      select() { return this },
      eq(k, v) { matches = matches.filter(row => row[k] === v); return this },
      is(k, v) { return this.eq(k, v) },
      neq(k, v) { matches = matches.filter(row => row[k] != null && row[k] !== v); return this },
      maybeSingle() { return { data: matches[0], error: unavailable } },
      limit(n) { return { data: matches.slice(0,n) } },
      upsert(row, options) {
        assert.equal(options.onConflict, 'client_event_id')
        assert.equal(options.ignoreDuplicates, true)
        if (!rows.some(r => r.client_event_id === row.client_event_id)) rows.push(JSON.parse(JSON.stringify(row)))
        return { error: null }
      },
    }
  } }
  const route = load('../app/api/signup-attribution/route.ts', {
    crypto: { createHash },
    '@/lib/auth-server': { getCurrentUser: async () => user },
    '@/lib/conversion-events': events,
    '@/lib/verification-traffic': verification,
    '../../../../../packages/acquisition-attribution': referral,
    '@/lib/supabase-server': { createServiceRoleClient: () => db },
    '@/lib/rate-limit': { rateLimit: () => ({ check: async () => { if (limited) throw Error('rate') } }),
      isRateLimitExceededError: e => e.message === 'rate' },
  }, env)
  const post = async (body = pointer, requestOrigin = origin) => route.POST(new Request(origin + '/api/signup-attribution', {
    method: 'POST', headers: { origin: requestOrigin, 'content-type': 'application/json' }, body: JSON.stringify(body),
  }))
  return { start, signup, rows, post }
}

test('verified receipt joins a new member through checkout once, without duplicating signup or granting consent', async () => {
  const { rows, post } = fixture()
  const before = JSON.stringify(rows)
  const responses = await Promise.all([post(), post()])
  assert.deepEqual(responses.map(r => r.status), [204, 204])
  assert.equal(rows.length, 3)
  assert.equal(JSON.stringify(rows.slice(0,2)), before)
  const link = rows[2]
  assert.equal(link.event_name, 'signup_attribution_linked')
  assert.equal(link.member_email, null)
  assert.equal(link.member_uid, 'one')
  assert.deepEqual(link.event_data, { source: 'signup_link', startId: 'start1', first_referrer: 'youtube' })
  assert.equal(events.isBrowserConversionEventName(link.event_name), false)
  rows.push({ ...link, event_name: 'checkout_handoff', utm_source: 'unrelated', event_data: {} })
  const report = funnel.buildConversionFunnel(rows)
  assert.equal(report.cohortSize, 1)
  assert.equal(report.cohortMembers[0].source, 'youtube')
  assert.equal(report.attributionCoverage.campaignKnown, 0)
})

test('the route refuses forged identities, arbitrary events and untrusted requests', async () => {
  const { post, rows } = fixture()
  assert.equal((await post({ ...pointer, memberUid: 'someone' })).status, 400)
  assert.equal((await post({ ...pointer, eventId: 'outseta-signup:one' })).status, 400)
  assert.equal((await post(pointer, 'https://untrusted.invalid')).status, 403)
  assert.equal((await post({ ...pointer, anonymousId: 'anon:22222222222' })).status, 202)
  assert.equal(rows.length, 2)
  for (const [options,status] of [[{user:null},401],[{user:{sub:'two'}},202],[{limited:true},429],[{unavailable:true},503],
    [{env:{VERCEL_ENV:'preview',INTELLIGENCE_OS_ADMIN_ENABLED:'true'}},204]]) {
    const f = fixture(options)
    assert.equal((await f.post()).status, status)
    assert.equal(f.rows.length, 2)
  }
})

test('only the authoritative webhook can satisfy a pending request', async () => {
  const { signup, rows, post } = fixture()
  signup.source_page = '/welcome'
  assert.equal((await post()).status, 202)
  assert.equal(rows.length, 2)
  signup.source_page = 'outseta_webhook'
  assert.equal((await post()).status, 204)
  assert.equal(rows.length, 3)
})

test('shared IDs, later logins, expired, invalid, signed-in and QA starts never attach', async () => {
  for (const change of [
    f => f.rows.push({ anonymous_id: pointer.anonymousId, member_uid: 'two' }),
    f => { f.start.created_at = ago(1) },
    f => { f.start.occurred_at = ago(1) },
    f => { f.start.created_at = f.start.occurred_at = ago(125) },
    f => { f.start.created_at = f.start.occurred_at = ago(3001); f.signup.occurred_at = ago(3000) },
    f => { f.signup.occurred_at = 'invalid' },
    f => { f.start.member_uid = 'one' },
    f => { f.start.event_data.first_utm_source = 'verification' },
  ]) {
    const f = fixture()
    change(f)
    const length = f.rows.length
    await f.post()
    assert.equal(f.rows.length, length, String(change))
  }
})

test('unrecognized referral content cannot be copied to a member record', async () => {
  const f = fixture()
  f.start.event_data.first_referrer = 'https://example.invalid/?private=yes'
  await f.post()
  assert.deepEqual(f.rows[2].event_data, { source: 'signup_link', startId: 'start1' })
})
