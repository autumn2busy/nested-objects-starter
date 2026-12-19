import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import crypto from 'node:crypto'
import ts from 'typescript'

function load(file, modules = {}, globals = {}) {
  const context = { exports: {}, URL, Buffer, AbortSignal, Error, console: { log() {}, warn() {}, error() {} }, process: { env: {} }, require: name => {
    if (!(name in modules)) throw Error('Unexpected dependency ' + name); return modules[name]
  }, ...globals }
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, context); return context.exports
}
const plan = { DIRECTORY_PASS_PLAN_UID: 'PassPlan', PLAN_UIDS: { FREE: 'FreePlan' } }
const payment = load('../lib/directory-pass-payment.ts')
const orders = load('../lib/active-campaign-pass-orders.ts')
const entitlement = load('../lib/directory-pass-entitlement.ts', { 'server-only': {}, './plan-config': plan })
const reads = load('../lib/nonrecurring-provider-reads.ts', { '@/lib/directory-pass-payment': payment,
  '@/lib/directory-pass-entitlement': entitlement, '@/lib/plan-config': plan })
const ac = load('../lib/active-campaign-nonrecurring-client.ts', { '@/lib/nonrecurring-provider-reads': reads, '@/lib/active-campaign-pass-orders': orders })
function fixture({ mode = 'verify', missing = false, held = false, profileMissing = false, lostCustomer = false } = {}) {
  const calls = [], intents = new Set()
  const profile = { id: 'profile', user_email: 'member@fixture.test', outseta_person_uid: 'Person01', outseta_account_id: 'Account1',
    subscription_status: 'active', ac_contact_id: missing ? null : '123', ac_customer_id: missing ? null : '456' }
  let contact = missing ? null : { id: '123', email: profile.user_email }
  let customer = missing ? null : { id: '456', email: profile.user_email, externalid: 'Person01', connectionid: '4', acceptsMarketing: '1' }
  const account = { Uid: 'Account1', IsDemo: false, IsLivemode: true, AccountStage: 2, PersonAccount: [{ IsPrimary: true, Person: { Uid: 'Person01' } }],
    CurrentSubscription: { Uid: 'Subscr01', Plan: { Uid: 'FreePlan' }, EndDate: null }, LatestSubscription: { Uid: 'Subscr01' } }
  const invoice = { Uid: 'Invoice1', AmountPaid: 0, Subscription: { Account: { Uid: 'Account1' }, Plan: { Uid: 'PassPlan' }, BillingRenewalTerm: 4 } }
  const db = { from(table) {
    let operation = 'read', value
    const q = { select() { return q }, eq() { return q }, is() { return q }, or() { return q }, limit() { return q },
      insert(v) { operation = 'insert'; value = v; return q }, update(v) { operation = 'update'; value = v; return q }, single() { return q },
      then(resolve) {
        if (table === 'profiles' && operation === 'read') return Promise.resolve({ data: profileMissing ? [] : [profile], error: null }).then(resolve)
        if (table === 'member_offboarding_holds') return Promise.resolve({ data: held ? [{ account_uid: 'Account1' }] : [], error: null }).then(resolve)
        if (table === 'profiles' && operation === 'update') { calls.push('profile-link'); Object.assign(profile, value); return Promise.resolve({ data: value, error: null }).then(resolve) }
        if (table === 'ac_nonrecurring_identity_intents' && operation === 'insert') {
          calls.push('intent:' + value.kind)
          if (intents.has(value.kind)) return Promise.resolve({ data: null, error: { code: '23505' } }).then(resolve)
          intents.add(value.kind); return Promise.resolve({ data: { person_uid: 'Person01' }, error: null }).then(resolve)
        }
        throw Error('unexpected_database_write')
      } }; return q
  } }
  const env = { AC_NONRECURRING_SYNC_MODE: mode, AC_CONNECTION_ID: '4', AC_API_URL: 'https://awilliams.api-us1.com', AC_API_KEY: 'fixture',
    OUTSETA_API_KEY: 'fixture', OUTSETA_API_SECRET: 'fixture' }
  const fetcher = async (url, init) => {
    const u = new URL(url), path = u.pathname, method = init.method
    calls.push(method + ':' + path)
    assert.equal(init.redirect, 'error'); assert.equal(init.cache, 'no-store')
    const respond = data => ({ ok: true, json: async () => data })
    if (url.includes('.outseta.com')) {
      assert.equal(method, 'GET')
      if (path.includes('/crm/accounts/')) return respond(account)
      if (path.includes('/crm/people/')) return respond({ Uid: 'Person01', Email: profile.user_email, PersonAccount: [{ IsPrimary: true, Account: { Uid: account.Uid } }] })
      if (path.includes('/billing/transactions/')) return respond({ metadata: { total: 0 }, items: [] })
      if (path.includes('/billing/invoices/')) {
        assert.equal(u.searchParams.get('donotlog'), '1')
        const fields = u.searchParams.get('fields')?.split(',') ?? []
        // Outseta's default invoice contains the term but omits both nested identities.
        const subscription = { ...invoice.Subscription }
        if (!fields.includes('Subscription.Account.Uid')) delete subscription.Account
        if (!fields.includes('Subscription.Plan.Uid')) delete subscription.Plan
        return respond({ ...invoice, Subscription: subscription })
      }
    }
    if (method === 'POST') {
      const body = JSON.parse(init.body)
      if (path.endsWith('/contact/sync')) { contact = { id: '123', ...body.contact }; return respond({ contact }) }
      if (path.endsWith('/ecomCustomers')) { if (lostCustomer) throw Error('transport'); customer = { id: '456', ...body.ecomCustomer }; return respond({ ecomCustomer: customer }) }
      throw Error('forbidden_provider_write')
    }
    if (path.endsWith('/contacts')) return respond({ contacts: contact ? [contact] : [], meta: { total: contact ? '1' : '0' } })
    if (path.endsWith('/ecomCustomers')) return respond({ ecomCustomers: customer ? [customer] : [], meta: { total: customer ? '1' : '0' } })
    if (path.endsWith('/automations')) return respond({ automations: [], meta: { total: '0' } })
    if (path.endsWith('/contactAutomations')) return respond({ contactAutomations: [], meta: { total: '0' } })
    throw Error('unexpected_request')
  }
  const service = load('../lib/nonrecurring-ac-sync.ts', { 'server-only': {}, '@/lib/supabase-admin': { createServiceRoleClient: () => db },
    '@/lib/plan-config': plan, '@/lib/directory-pass-payment': payment, '@/lib/active-campaign-pass-orders': orders,
    '@/lib/active-campaign-nonrecurring-client': ac, '@/lib/nonrecurring-provider-reads': reads }, { process: { env } })
  return { calls, account, profile, env, intents, invoice,
    run: invoiceUid => service.reconcileNonrecurringAccount('Account1', invoiceUid, { fetcher, now: () => '2026-11-14T18:00:00Z' }),
    runPass: (invoiceUid, accountUid = 'Account1') => service.reconcileDirectoryPassAccount(accountUid, invoiceUid, { fetcher, now: () => '2026-11-14T18:00:00Z' }) }
}
test('verify mode confirms Free identity without provider, profile or receipt writes', async () => {
  const f = fixture(), result = await f.run()
  assert.equal(result.code, 'free_customer_only_nonrecurring'); assert.equal(result.providerWrite, false)
  assert.equal(f.calls.some(x => !x.startsWith('GET:')), false)
  assert.equal(f.calls.some(x => x.includes('billing')), false)
})
test('Free signup creates only contact/customer with durable intents and saves independently read links', async () => {
  const f = fixture({ mode: 'apply', missing: true }), result = await f.run()
  assert.equal(result.state, 'verified'); assert.equal(result.providerWrite, true)
  assert.ok(f.calls.indexOf('intent:contact') < f.calls.indexOf('POST:/api/3/contact/sync'))
  assert.ok(f.calls.indexOf('intent:customer') < f.calls.indexOf('POST:/api/3/ecomCustomers'))
  assert.equal(f.profile.ac_customer_id, '456'); assert.equal(f.profile.ac_contact_id, '123')
  const before = f.calls.filter(x => x.startsWith('POST:')).length
  assert.equal((await f.run()).providerWrite, false)
  assert.equal(f.calls.filter(x => x.startsWith('POST:')).length, before)
})
test('uncertain customer creation can only reconcile GET and never posts again', async () => {
  const f = fixture({ mode: 'apply', missing: true, lostCustomer: true })
  assert.equal((await f.run()).state, 'uncertain')
  const posts = f.calls.filter(x => x.startsWith('POST:')).length
  assert.equal((await f.run()).state, 'blocked')
  assert.equal(f.calls.filter(x => x.startsWith('POST:')).length, posts)
})
for (const [name, options, mutate] of [
  ['offboarding hold', { held: true }, () => {}], ['missing profile', { profileMissing: true }, () => {}],
  ['current cancellation', {}, f => f.account.AccountStage = 4], ['cached removal', {}, f => f.profile.subscription_status = 'removed'],
]) test('Free creation blocks ' + name, async () => {
  const f = fixture({ mode: 'apply', missing: true, ...options }); mutate(f)
  assert.equal((await f.run()).state, 'blocked'); assert.equal(f.calls.some(x => x.startsWith('POST:')), false)
})
test('live zero-dollar invoice is excluded before missing Stripe configuration is considered', async () => {
  const f = fixture(); f.account.CurrentSubscription.Plan.Uid = 'PassPlan'
  const result = await f.run('Invoice1')
  assert.equal(result.orders[0].code, 'zero_charge_invoice'); assert.equal(result.providerWrite, false)
})
test('actual zero-charge test account is excluded before Stripe or customer writes', async () => {
  const f = fixture({ mode: 'apply', missing: true }); f.account.IsLivemode = false
  const result = await f.run('Invoice1')
  assert.equal(result.code, 'qa_demo_or_test_account'); assert.equal(f.calls.some(x => x.startsWith('POST:')), false)
})
for (const passOnly of [false, true]) test(passOnly ? 'Pass-only apply preserves ordinary Free membership routing' : 'global mode routes Free after profile insert without lifecycle events', async () => {
  const calls = []
  const query = { select() { return query }, eq() { return query }, update() { return query }, insert() { calls.push('profile-insert'); return query },
    async single() { return calls.includes('profile-insert') ? { data: { id: 'profile' }, error: null } : { data: null, error: null } } }
  const route = load('../app/api/webhooks/outseta/route.ts', {
    'next/server': { NextResponse: { json: (data, init = {}) => ({ data, status: init.status || 200 }) } },
    '@supabase/supabase-js': { createClient: () => ({ from: () => query }) }, crypto: { default: { randomUUID: () => 'fixture-uuid' } },
    '@/lib/security': { verifyOutsetaSignature: () => true }, '@/lib/free-to-pro-lifecycle': { buildPaidLifecycleDecision: () => { if (!passOnly) throw Error('unexpected_lifecycle'); calls.push('lifecycle-decision'); return { shouldTrack: false, reason: 'free' } } },
    '@/lib/conversion-events': { recordConversionEvent: async () => {} },
    '@/lib/free-journey-operation-producer': { emitFreeJourneySourceEvent: async () => { if (!passOnly) throw Error('unexpected_journey'); calls.push('existing-journey-routing'); return { recoveryRequired: false } } },
    '@/lib/outseta-billing-stage': { mapOutsetaBillingStage: () => 'active' },
    '@/lib/outseta-plan-billing': { isConfiguredDirectoryPass: () => false, mapOutsetaPlanTier: () => 'free', outsetaSubscriptionEndDate: () => null },
    '@/lib/active-campaign-deep-data': { syncFullProfileDeepData: async () => { calls.push('legacy-customer-sync'); return { recoveryRequired: false, status: 'verified', steps: [] } } },
    '@/lib/ac-event-tracking': {},
    '@/lib/nonrecurring-ac-sync': { reconcileNonrecurringAccount: async () => { calls.push('reconcile'); return { state: 'verified', code: 'free_customer_only_nonrecurring' } } },
  }, { process: { env: { ...(passOnly ? { AC_PASS_PAYMENT_SYNC_MODE: 'apply' } : { AC_NONRECURRING_SYNC_MODE: 'apply' }), OUTSETA_WEBHOOK_SECRET: 'fixture', SUPABASE_URL: 'fixture', SUPABASE_SERVICE_ROLE_KEY: 'fixture' } } })
  const response = await route.POST({ headers: { get: () => 'fixture' }, text: async () => JSON.stringify({ Uid: 'Person01', Email: 'member@fixture.test',
    PersonAccount: [{ IsPrimary: true, Account: { Uid: 'Account1', CurrentSubscription: { Plan: { Uid: 'FreePlan' } } } }] }) })
  assert.equal(response.status, 200); assert.deepEqual(calls, passOnly ? ['profile-insert', 'legacy-customer-sync', 'existing-journey-routing', 'lifecycle-decision'] : ['profile-insert', 'reconcile'])
})


test('Pass mode is independent of the global Free routing flag', async () => {
  const f = fixture(); delete f.env.AC_NONRECURRING_SYNC_MODE; f.env.AC_PASS_PAYMENT_SYNC_MODE = 'verify'
  f.account.CurrentSubscription.Plan.Uid = 'PassPlan'
  const r = await f.runPass('Invoice1')
  assert.equal(r.state, 'verified'); assert.equal(r.orders[0].code, 'zero_charge_invoice')
  assert.ok(f.calls.includes('GET:/api/3/automations'))
  assert.equal(f.calls.some(x => !x.startsWith('GET:')), false)
  assert.equal((await f.run()).code, 'nonrecurring_sync_disabled')
})

test('global apply never enables the dedicated Pass purpose', async () => {
  const f = fixture({ mode: 'apply' }); f.account.CurrentSubscription.Plan.Uid = 'PassPlan'
  assert.equal((await f.runPass('Invoice1')).code, 'pass_payment_sync_disabled')
  assert.deepEqual(f.calls, [])
})

test('Pass apply cannot create Free identities or alter their profile links', async () => {
  const f = fixture({ missing: true }); delete f.env.AC_NONRECURRING_SYNC_MODE; f.env.AC_PASS_PAYMENT_SYNC_MODE = 'apply'
  assert.equal((await f.runPass()).code, 'outside_pass_payment_scope')
  assert.equal(f.calls.some(x => x.includes('/api/3/') || !x.startsWith('GET:')), false)
  assert.equal(f.profile.ac_contact_id, null); assert.equal(f.profile.ac_customer_id, null)
})

test('Pass purpose requires existing stored contact and customer links even for a Pass account', async () => {
  const f = fixture({ missing: true }); delete f.env.AC_NONRECURRING_SYNC_MODE; f.env.AC_PASS_PAYMENT_SYNC_MODE = 'apply'
  f.account.CurrentSubscription.Plan.Uid = 'PassPlan'
  assert.equal((await f.runPass('Invoice1')).code, 'pass_existing_identity_required')
  assert.equal(f.calls.some(x => !x.startsWith('GET:')), false); assert.equal(f.intents.size, 0)
})

for (const [name, change] of [
  ['another product', f => f.invoice.Subscription.Plan.Uid = 'ProPlan1'],
  ['missing account', f => delete f.invoice.Subscription.Account],
  ['missing plan', f => delete f.invoice.Subscription.Plan],
  ['recurring invoice', f => f.invoice.Subscription.BillingRenewalTerm = 1],
  ['another account', f => f.invoice.Subscription.Account.Uid = 'Other001'],
]) test('Pass operator blocks ' + name + ' before AC identity operations', async () => {
  const f = fixture(); f.env.AC_PASS_PAYMENT_SYNC_MODE = 'apply'; change(f)
  const r = await f.runPass('Invoice1'); assert.notEqual(r.state, 'verified')
  assert.equal(f.calls.some(x => x.includes('/api/3/') || !x.startsWith('GET:')), false)
})

test('verify mode explicitly requests nested identities on both Pass reads and skips zero cash', async () => {
  const f = fixture()
  f.env.AC_PASS_PAYMENT_SYNC_MODE = 'verify'
  f.account.CurrentSubscription.Plan.Uid = 'PassPlan'
  const result = await f.runPass('Invoice1')
  assert.equal(result.orders[0]?.code, 'zero_charge_invoice')
  assert.equal(result.providerWrite, false)
  assert.equal(f.calls.filter(x => x.includes('/billing/invoices/')).length, 2)
  assert.ok(f.calls.every(x => x.startsWith('GET:')))
})

test('historical Pass invoice after cancellation retains existing-identity readback without creation', async () => {
  const f = fixture(); f.env.AC_PASS_PAYMENT_SYNC_MODE = 'verify'; f.profile.subscription_status = 'canceled'; f.account.AccountStage = 4
  const r = await f.runPass('Invoice1')
  assert.equal(r.orders[0].code, 'zero_charge_invoice'); assert.equal(r.providerWrite, false)
  assert.equal(f.calls.some(x => !x.startsWith('GET:')), false)
})

const actualSecurity = load('../lib/security.ts', { crypto: { default: crypto } })
function passRouteFixture(passMode = 'verify', globalMode) {
  const calls = [], env = { OUTSETA_WEBHOOK_SECRET: 'fixture-hmac-secret' }
  if (passMode !== undefined) env.AC_PASS_PAYMENT_SYNC_MODE = passMode
  if (globalMode !== undefined) env.AC_NONRECURRING_SYNC_MODE = globalMode
  const route = load('../app/api/webhooks/outseta-nonrecurring/route.ts', {
    'next/server': { NextResponse: { json: (body, init) => ({ body, ...init }) } },
    'node:crypto': crypto, '@/lib/security': actualSecurity,
    '@/lib/nonrecurring-ac-sync': {
      reconcileDirectoryPassAccount: async (...args) => { calls.push(['pass', ...args]); return { state: 'verified' } },
      reconcileNonrecurringAccount: async (...args) => { calls.push(['legacy', ...args]); return { state: 'verified' } },
    },
  }, { process: { env } })
  return { calls, env, async call(body, signed = true) {
    const raw = JSON.stringify(body)
    const signature = signed ? 'sha256=' + crypto.createHmac('sha256', env.OUTSETA_WEBHOOK_SECRET).update(raw).digest('hex') : 'invalid'
    return route.POST({ text: async () => raw, headers: { get: name => name === 'x-hub-signature-256' ? signature : null } })
  } }
}
const operation = () => ({ operation: 'pass-payment-only-v1', mode: 'verify', issuedAt: Date.now(), accountUid: 'Account1', invoiceUid: 'Invoice1' })

test('actual HMAC exact-invoice operation routes to Pass only with global routing unset', async () => {
  const f = passRouteFixture(); const r = await f.call(operation())
  assert.equal(r.status, 200); assert.equal(r.headers['Cache-Control'], 'no-store')
  assert.deepEqual(f.calls, [['pass', 'Account1', 'Invoice1']])
})

test('signed Pass account callback cannot enter legacy reconciliation', async () => {
  const f = passRouteFixture('apply'); assert.equal((await f.call({ Uid: 'Account1', PersonAccount: [] })).status, 200)
  assert.deepEqual(f.calls, [['pass', 'Account1', undefined]])
})

test('Pass request rejects signature, stale/future time, mode replay, extra keys and wrong operation', async () => {
  const f = passRouteFixture()
  assert.equal((await f.call(operation(), false)).status, 401)
  for (const change of [x => ({ ...x, issuedAt: x.issuedAt - 120001 }), x => ({ ...x, issuedAt: x.issuedAt + 60000 }),
    x => ({ ...x, mode: 'apply' }), x => ({ ...x, extra: true }), x => ({ ...x, operation: 'free-customer-only-v1' }),
    x => ({ ...x, invoiceUid: undefined }), x => ({ ...x, invoiceUid: '../bad' })]) assert.equal((await f.call(change(operation()))).status, 400)
  assert.deepEqual(f.calls, [])
})

test('invalid Pass setting fails closed instead of using the global apply mode', async () => {
  const f = passRouteFixture('invalid', 'apply')
  assert.equal((await f.call(operation())).status, 503); assert.deepEqual(f.calls, [])
})

test('absent Pass setting preserves the legacy signed callback route', async () => {
  const f = passRouteFixture('verify', 'verify'); delete f.env.AC_PASS_PAYMENT_SYNC_MODE
  assert.equal((await f.call({ Uid: 'Account1', PersonAccount: [] })).status, 200)
  assert.deepEqual(f.calls, [['legacy', 'Account1', undefined]])
})

test('Pass purpose excludes the known QA account even when live flags are true', async () => {
  const f = fixture(); f.env.AC_PASS_PAYMENT_SYNC_MODE = 'apply'
  f.account.Uid = 'Rm8ZJBE9'; f.profile.outseta_account_id = f.account.Uid
  f.account.CurrentSubscription.Plan.Uid = 'PassPlan'; f.invoice.Subscription.Account.Uid = f.account.Uid
  const r = await f.runPass('Invoice1', f.account.Uid)
  assert.equal(r.code, 'qa_demo_or_test_account'); assert.equal(r.providerWrite, false)
  assert.equal(f.calls.some(x => x.includes('/api/3/') || !x.startsWith('GET:')), false)
})
