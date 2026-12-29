import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const ts = require('typescript')
const clone = value => JSON.parse(JSON.stringify(value))

function load(relativePath, imports = {}, globals = {}) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  vm.runInNewContext(code, {
    exports, Error, Response, ...globals,
    require(name) {
      assert.ok(Object.hasOwn(imports, name), `Unexpected import: ${name}`)
      return imports[name]
    },
  })
  return exports
}

const conversion = load('../lib/conversion-events.ts')

// These are boundary tests of real route/writer source. The recording Supabase
// adapter proves the issued persistence contract, not a deployed DB's schema,
// RLS, or uniqueness enforcement. Auth, AC, and rate limiting are isolated stubs.
function createHarness({
  user = null,
  storageError = null,
  environment = {},
  rateLimitError = null,
  storedRows = new Map(),
} = {}) {
  const calls = { writes: [], reads: [], campaigns: [], completions: [], journeys: [], auth: 0, clients: 0, limits: [], errors: [] }
  const supabase = {
    from(table) {
      return {
        async upsert(row, options) {
          calls.writes.push(clone({ table, row, options }))
          if (!storageError) {
            const key = row.client_event_id ?? `anonymous:${storedRows.size}`
            if (!options?.ignoreDuplicates || !storedRows.has(key)) {
              storedRows.set(key, clone(row))
            }
          }
          return { error: storageError }
        },
        select(columns) {
          const filters = {}
          const builder = {
            eq(column, value) { filters[column] = value; return builder },
            limit() { return builder },
            async single() {
              calls.reads.push(clone({ table, columns, filters }))
              const row = storedRows.get(filters.client_event_id)
              if (!row || row.event_name !== filters.event_name || row.member_uid !== filters.member_uid) {
                return { data: null, error: { code: 'PGRST116', message: 'Synthetic receipt missing' } }
              }
              return { data: clone(row), error: null }
            },
          }
          return builder
        },
      }
    },
  }
  const route = load('../app/api/conversion-events/route.ts', {
    crypto: { createHash: require('node:crypto').createHash },
    'next/server': { NextResponse: { json: (body, options) => Response.json(body, options) } },
    '@/lib/auth-server': {
      getCurrentUser: async () => { calls.auth++; return user },
      getOutsetaUserId: current => current?.uid ?? null,
      getPlanName: uid => uid === 'synthetic-server-plan' ? 'Pro' : 'Unknown',
      PLAN_UIDS: { FREE: 'L9nbKV9Z' },
    },
    '@/lib/ac-event-tracking': {
      trackACServerEvent: async event => { calls.campaigns.push(clone(event)); return true },
    },
    '@/lib/conversion-events': conversion,
    '@/lib/verification-traffic': load('../lib/verification-traffic.ts'),
    '@/lib/free-onboarding-completion': {
      reconcileFreeOnboardingCompletionFromEnvironment: async input => {
        calls.completions.push({
          outsetaPersonUid: input.outsetaPersonUid,
          subscriptionUid: input.subscriptionUid,
          planUid: input.planUid,
          freePlanUid: input.freePlanUid,
        })
        return { status: 'disabled' }
      },
    },
    '@/lib/free-journey-operation-producer': {
      emitFreeJourneySourceEvent: async input => {
        calls.journeys.push(clone(input))
        return { status: 'disabled', code: 'producer_disabled', recoveryRequired: false, automaticRetry: false, httpStatus: null, evaluationId: null }
      },
    },
    '@/lib/rate-limit': {
      rateLimit: () => ({ check: async key => {
        calls.limits.push(key)
        if (rateLimitError) throw rateLimitError
      } }),
      isRateLimitExceededError: error => error?.code === 'RATE_LIMIT_EXCEEDED',
      isRateLimitUnavailableError: error => error?.code === 'RATE_LIMIT_BACKEND_UNAVAILABLE',
    },
    '@/lib/supabase-server': {
      createServiceRoleClient: () => { calls.clients++; return supabase },
    },
  }, {
    process: { env: environment },
    console: { error: (...args) => calls.errors.push(args) },
  })
  function post(overrides = {}, headers = {}) {
    return route.POST(new Request('http://synthetic.invalid/api/conversion-events', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({
        event: 'pricing_view', clientEventId: 'event:synthetic-1',
        anonymousId: 'anon:synthetic', sessionId: 'session:synthetic',
        eventData: { sourcePage: '/membership-pricing', utm_source: 'example_campaign' },
        ...overrides,
      }),
    }))
  }
  return { calls, storedRows, supabase, route, post }
}

test('anonymous intent is persisted without caller-supplied member or plan identity', async () => {
  const harness = createHarness()
  const response = await harness.post({
    memberUid: 'forged-member', memberEmail: 'forged@example.test',
    planUid: 'forged-plan', planName: 'Founders',
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { recorded: true, activeCampaignTracked: false })
  const { table, row } = harness.calls.writes[0]
  assert.equal(table, 'conversion_events')
  assert.equal(row.event_name, 'pricing_view')
  assert.equal(row.member_uid, null)
  assert.equal(row.member_email, null)
  assert.equal(row.plan_uid, null)
  assert.equal(row.plan_name, null)
  assert.equal(row.source_page, '/membership-pricing')
  assert.equal(row.utm_source, 'example_campaign')
  assert.equal(harness.calls.campaigns.length, 0)
})

test('authenticated identity and plan come from the server session', async () => {
  const harness = createHarness({ user: {
    uid: 'synthetic-server-member', email: 'Member@Example.test', 'outseta:planUid': 'synthetic-server-plan',
  } })
  const response = await harness.post({
    memberUid: 'forged-member', memberEmail: 'forged@example.test', planUid: 'forged-plan', planName: 'Founders',
  })
  assert.equal(response.status, 200)
  const { row } = harness.calls.writes[0]
  assert.equal(row.member_uid, 'synthetic-server-member')
  assert.equal(row.member_email, 'member@example.test')
  assert.equal(row.plan_uid, 'synthetic-server-plan')
  assert.equal(row.plan_name, 'Pro')
  assert.equal(harness.calls.campaigns.length, 1)
  assert.equal(harness.calls.campaigns[0].email, 'Member@Example.test')
  assert.equal(harness.calls.campaigns[0].event, 'pricing_view')
})

test('income completion requires strict signed member and lifecycle-cycle identity', async () => {
  for (const [user, status] of [
    [null, 401],
    [{ uid: 'fallback-member', 'outseta:subscriptionUid': 'cycle-one' }, 401],
    [{ sub: 'signed-member' }, 409],
  ]) {
    const harness = createHarness({ user })
    const response = await harness.post({ event: 'income_scenario_completed' })
    assert.equal(response.status, status)
    assert.equal(harness.calls.auth, 1)
    assert.equal(harness.calls.clients, 0)
    assert.equal(harness.calls.writes.length, 0)
    assert.equal(harness.calls.campaigns.length, 0)
  }
})

test('income completion persists only the server-derived member, cycle, and fixed metadata', async () => {
  const user = {
    sub: 'signed-member',
    email: 'private@example.test',
    'outseta:subscriptionUid': 'signed-cycle',
    'outseta:planUid': 'synthetic-server-plan',
  }
  const harness = createHarness({ user })
  const response = await harness.post({
    event: 'income_scenario_completed',
    clientEventId: 'forged-event-id',
    anonymousId: 'forged-anonymous-id',
    sessionId: 'forged-session-id',
    memberUid: 'forged-member',
    memberEmail: 'forged@example.test',
    planUid: 'forged-plan',
    planName: 'Founders',
    occurredAt: '2020-01-01T00:00:00.000Z',
    eventData: {
      sourcePage: '/forged',
      source: 'forged',
      completionContract: 'forged',
      lifecycleCycleId: 'forged-cycle',
      assignmentsPerMonth: 99,
      monthlyNet: 123456,
    },
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { recorded: true, activeCampaignTracked: false })
  assert.equal(harness.calls.writes.length, 1)
  assert.equal(harness.calls.campaigns.length, 0)

  const { table, row, options } = harness.calls.writes[0]
  const expectedDigest = require('node:crypto').createHash('sha256')
    .update(JSON.stringify(['income_scenario_completed', 'v1', 'signed-member', 'signed-cycle']))
    .digest('hex')
  assert.equal(table, 'conversion_events')
  assert.equal(row.client_event_id, `income_scenario_completed:v1:${expectedDigest}`)
  assert.equal(row.event_name, 'income_scenario_completed')
  assert.equal(row.member_uid, 'signed-member')
  assert.equal(row.member_email, null)
  assert.equal(row.anonymous_id, null)
  assert.equal(row.session_id, null)
  assert.equal(row.plan_uid, null)
  assert.equal(row.plan_name, null)
  assert.equal(row.source_page, '/tools/income-calculator')
  assert.equal(row.source, 'income_scenarios')
  assert.deepEqual(row.event_data, {
    sourcePage: '/tools/income-calculator',
    source: 'income_scenarios',
    completionContract: 'v1',
    lifecycleCycleId: 'signed-cycle',
  })
  assert.notEqual(row.occurred_at, '2020-01-01T00:00:00.000Z')
  assert.deepEqual(options, { onConflict: 'client_event_id', ignoreDuplicates: true })
  assert.equal(harness.calls.reads.length, 1)
  assert.deepEqual(harness.calls.journeys, [{
    kind: 'income_scenario_completed',
    occurredAt: row.occurred_at,
    outsetaPersonUid: 'signed-member',
    subscriptionUid: 'signed-cycle',
  }])
})

test('income completion retries reuse one key per member lifecycle cycle', async () => {
  const first = createHarness({ user: {
    sub: 'signed-member', 'outseta:subscriptionUid': 'cycle-one',
  } })
  await first.post({ event: 'income_scenario_completed', clientEventId: 'first-forgery' })
  await first.post({
    event: 'income_scenario_completed',
    clientEventId: 'second-forgery',
    occurredAt: '2021-01-01T00:00:00.000Z',
  })

  assert.equal(first.calls.writes.length, 2)
  assert.equal(first.calls.writes[0].row.client_event_id, first.calls.writes[1].row.client_event_id)
  assert.equal(first.storedRows.size, 1)
  assert.deepEqual(first.calls.writes[0].options, {
    onConflict: 'client_event_id', ignoreDuplicates: true,
  })
  assert.deepEqual(first.calls.writes[1].options, first.calls.writes[0].options)

  const nextCycle = createHarness({ user: {
    sub: 'signed-member', 'outseta:subscriptionUid': 'cycle-two',
  } })
  await nextCycle.post({ event: 'income_scenario_completed' })
  assert.notEqual(
    nextCycle.calls.writes[0].row.client_event_id,
    first.calls.writes[0].row.client_event_id,
  )

  const nextMember = createHarness({ user: {
    sub: 'different-member', 'outseta:subscriptionUid': 'cycle-one',
  } })
  await nextMember.post({ event: 'income_scenario_completed' })
  assert.notEqual(
    nextMember.calls.writes[0].row.client_event_id,
    first.calls.writes[0].row.client_event_id,
  )
})

test('generic browser events cannot occupy the reserved income completion key', async () => {
  const storedRows = new Map()
  const memberUid = 'signed-member'
  const lifecycleCycleId = 'cycle-one'
  const digest = require('node:crypto').createHash('sha256')
    .update(JSON.stringify(['income_scenario_completed', 'v1', memberUid, lifecycleCycleId]))
    .digest('hex')
  const reservedKey = `income_scenario_completed:v1:${digest}`

  const generic = createHarness({ storedRows })
  const genericResponse = await generic.post({
    event: 'pricing_view',
    clientEventId: reservedKey,
  })
  assert.equal(genericResponse.status, 200)
  assert.equal(generic.calls.writes[0].row.event_name, 'pricing_view')
  assert.equal(generic.calls.writes[0].row.client_event_id, null)
  assert.equal(storedRows.size, 1)

  const completion = createHarness({
    storedRows,
    user: { sub: memberUid, 'outseta:subscriptionUid': lifecycleCycleId },
  })
  const completionResponse = await completion.post({ event: 'income_scenario_completed' })
  assert.equal(completionResponse.status, 200)
  assert.equal(storedRows.size, 2)
  assert.equal(storedRows.get(reservedKey)?.event_name, 'income_scenario_completed')
})

test('income completion storage failure returns 202 without marketing delivery', async () => {
  const storageError = { code: 'PGRST205', message: 'Synthetic unavailable storage' }
  const harness = createHarness({
    storageError,
    user: { sub: 'signed-member', 'outseta:subscriptionUid': 'signed-cycle', email: 'private@example.test' },
  })
  const response = await harness.post({ event: 'income_scenario_completed' })
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { recorded: false, activeCampaignTracked: false })
  assert.equal(harness.calls.writes.length, 1)
  assert.equal(harness.calls.campaigns.length, 0)
  assert.equal(harness.calls.journeys.length, 0)
  assert.equal(harness.calls.errors[0][0], '[Conversion Events] First-party storage failed:')
  assert.equal(harness.calls.errors[0][1], storageError)
})

test('lifecycle email consent requires strict signed person and membership-cycle identity', async () => {
  for (const [user, status] of [
    [null, 401],
    [{ uid: 'fallback-member', 'outseta:subscriptionUid': 'cycle-one', 'outseta:planUid': 'L9nbKV9Z' }, 401],
    [{ sub: 'signed-member', 'outseta:planUid': 'L9nbKV9Z' }, 409],
    [{ sub: 'signed-member', 'outseta:subscriptionUid': 'cycle-one' }, 403],
    [{ sub: 'signed-member', 'outseta:subscriptionUid': 'cycle-one', 'outseta:planUid': 'rQVqlLm6' }, 403],
  ]) {
    const harness = createHarness({ user })
    const response = await harness.post({ event: 'lifecycle_email_consent_requested' })
    assert.equal(response.status, status)
    assert.equal(harness.calls.auth, 1)
    assert.equal(harness.calls.clients, 0)
    assert.equal(harness.calls.writes.length, 0)
    assert.equal(harness.calls.campaigns.length, 0)
  }
})

test('lifecycle email consent stores only the server-canonical requested-only contract', async () => {
  const user = {
    sub: 'signed-person',
    email: 'private@example.test',
    'outseta:subscriptionUid': 'signed-subscription',
    'outseta:planUid': 'L9nbKV9Z',
  }
  const harness = createHarness({ user })
  const response = await harness.post({
    event: 'lifecycle_email_consent_requested',
    clientEventId: 'forged-event-id',
    anonymousId: 'forged-anonymous-id',
    sessionId: 'forged-session-id',
    memberUid: 'forged-member',
    memberEmail: 'forged@example.test',
    planUid: 'forged-plan',
    planName: 'Founders',
    occurredAt: '2020-01-01T00:00:00.000Z',
    eventData: {
      sourcePage: '/forged',
      source: 'forged',
      consentContract: 'forged',
      purpose: 'generic_marketing',
      lifecycleCycleId: 'forged-cycle',
      implicitConsent: true,
    },
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { recorded: true, activeCampaignTracked: false })
  assert.equal(harness.calls.writes.length, 1)
  assert.equal(harness.calls.campaigns.length, 0)

  const { table, row, options } = harness.calls.writes[0]
  const expectedDigest = require('node:crypto').createHash('sha256')
    .update(JSON.stringify([
      'lifecycle_email_consent_requested',
      'v1',
      'signed-person',
      'signed-subscription',
      'free_onboarding_and_conversion_email',
    ]))
    .digest('hex')
  assert.equal(table, 'conversion_events')
  assert.equal(row.client_event_id, `lifecycle_email_consent_requested:v1:${expectedDigest}`)
  assert.equal(row.event_name, 'lifecycle_email_consent_requested')
  assert.equal(row.member_uid, 'signed-person')
  assert.equal(row.member_email, null)
  assert.equal(row.anonymous_id, null)
  assert.equal(row.session_id, null)
  assert.equal(row.plan_uid, null)
  assert.equal(row.plan_name, null)
  assert.equal(row.source_page, '/welcome')
  assert.equal(row.source, 'member_consent')
  assert.deepEqual(row.event_data, {
    sourcePage: '/welcome',
    source: 'member_consent',
    consentContract: 'v1',
    purpose: 'free_onboarding_and_conversion_email',
    lifecycleCycleId: 'signed-subscription',
  })
  assert.notEqual(row.occurred_at, '2020-01-01T00:00:00.000Z')
  assert.deepEqual(options, { onConflict: 'client_event_id', ignoreDuplicates: true })
})

test('lifecycle email consent retries reuse one key per signed person and membership cycle', async () => {
  const storedRows = new Map()
  const first = createHarness({
    storedRows,
    user: { sub: 'signed-person', 'outseta:subscriptionUid': 'cycle-one', 'outseta:planUid': 'L9nbKV9Z' },
  })
  await first.post({ event: 'lifecycle_email_consent_requested', clientEventId: 'first-forgery' })
  await first.post({ event: 'lifecycle_email_consent_requested', clientEventId: 'second-forgery' })

  assert.equal(first.calls.writes.length, 2)
  assert.equal(first.calls.writes[0].row.client_event_id, first.calls.writes[1].row.client_event_id)
  assert.equal(storedRows.size, 1)

  const nextCycle = createHarness({
    user: { sub: 'signed-person', 'outseta:subscriptionUid': 'cycle-two', 'outseta:planUid': 'L9nbKV9Z' },
  })
  await nextCycle.post({ event: 'lifecycle_email_consent_requested' })
  assert.notEqual(nextCycle.calls.writes[0].row.client_event_id, first.calls.writes[0].row.client_event_id)

  const nextPerson = createHarness({
    user: { sub: 'different-person', 'outseta:subscriptionUid': 'cycle-one', 'outseta:planUid': 'L9nbKV9Z' },
  })
  await nextPerson.post({ event: 'lifecycle_email_consent_requested' })
  assert.notEqual(nextPerson.calls.writes[0].row.client_event_id, first.calls.writes[0].row.client_event_id)
})

test('generic browser events cannot occupy the reserved lifecycle consent key', async () => {
  const storedRows = new Map()
  const memberUid = 'signed-person'
  const lifecycleCycleId = 'cycle-one'
  const digest = require('node:crypto').createHash('sha256')
    .update(JSON.stringify([
      'lifecycle_email_consent_requested',
      'v1',
      memberUid,
      lifecycleCycleId,
      'free_onboarding_and_conversion_email',
    ]))
    .digest('hex')
  const reservedKey = `lifecycle_email_consent_requested:v1:${digest}`

  const generic = createHarness({ storedRows })
  const genericResponse = await generic.post({ event: 'pricing_view', clientEventId: reservedKey })
  assert.equal(genericResponse.status, 200)
  assert.equal(generic.calls.writes[0].row.client_event_id, null)

  const consent = createHarness({
    storedRows,
    user: { sub: memberUid, 'outseta:subscriptionUid': lifecycleCycleId, 'outseta:planUid': 'L9nbKV9Z' },
  })
  const consentResponse = await consent.post({ event: 'lifecycle_email_consent_requested' })
  assert.equal(consentResponse.status, 200)
  assert.equal(storedRows.get(reservedKey)?.event_name, 'lifecycle_email_consent_requested')
})

test('lifecycle email consent storage failure returns 202 without marketing delivery', async () => {
  const storageError = { code: 'PGRST205', message: 'Synthetic unavailable storage' }
  const harness = createHarness({
    storageError,
    user: {
      sub: 'signed-person',
      'outseta:subscriptionUid': 'signed-subscription',
      'outseta:planUid': 'L9nbKV9Z',
      email: 'private@example.test',
    },
  })
  const response = await harness.post({ event: 'lifecycle_email_consent_requested' })
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { recorded: false, activeCampaignTracked: false })
  assert.equal(harness.calls.writes.length, 1)
  assert.equal(harness.calls.campaigns.length, 0)
  assert.equal(harness.calls.errors[0][0], '[Conversion Events] First-party storage failed:')
  assert.equal(harness.calls.errors[0][1], storageError)
})

test('duplicate deliveries use the same stable key and insert-once conflict policy', async () => {
  const harness = createHarness()
  const occurredAt = new Date().toISOString()
  await harness.post({ occurredAt })
  await harness.post({ occurredAt })
  assert.equal(harness.calls.writes.length, 2)
  assert.deepEqual(harness.calls.writes[0], harness.calls.writes[1])
  assert.equal(harness.calls.writes[0].row.client_event_id, 'event:synthetic-1')
  assert.deepEqual(harness.calls.writes[0].options, { onConflict: 'client_event_id', ignoreDuplicates: true })
})

test('signup start retries reuse one client key and retain one stored intent', async () => {
  const storedRows = new Map()
  const harness = createHarness({ storedRows })
  const payload = {
    event: 'signup_started',
    clientEventId: 'event:signup-start-synthetic',
    occurredAt: new Date().toISOString(),
    eventData: { sourcePage: '/membership-pricing', plan: 'Pro' },
  }

  const first = await harness.post(payload)
  const second = await harness.post(payload)

  assert.equal(first.status, 200)
  assert.deepEqual(await first.json(), { recorded: true, activeCampaignTracked: false })
  assert.equal(second.status, 200)
  assert.deepEqual(await second.json(), { recorded: true, activeCampaignTracked: false })
  assert.equal(harness.calls.writes.length, 2)
  assert.deepEqual(harness.calls.writes[0], harness.calls.writes[1])
  assert.equal(storedRows.size, 1)
  assert.equal(storedRows.get(payload.clientEventId)?.event_name, 'signup_started')
  assert.deepEqual(storedRows.get(payload.clientEventId)?.event_data, { ...payload.eventData, signupLinkRequired: true })
})

test('signup start storage failure returns 202 without claiming a recorded anonymous intent', async () => {
  const storageError = { code: 'PGRST205', message: 'Synthetic unavailable conversion ledger' }
  const harness = createHarness({ storageError })
  const response = await harness.post({
    event: 'signup_started',
    clientEventId: 'event:signup-start-unavailable',
    eventData: { sourcePage: '/membership-pricing', plan: 'Elite' },
  })

  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { recorded: false, activeCampaignTracked: false })
  assert.equal(harness.storedRows.size, 0)
  assert.equal(harness.calls.writes.length, 1)
  assert.equal(harness.calls.campaigns.length, 0)
  assert.equal(harness.calls.errors[0][0], '[Conversion Events] First-party storage failed:')
  assert.equal(harness.calls.errors[0][1], storageError)
})

test('unavailable storage is reported as unrecorded even when the AC stub accepts the event', async () => {
  const storageError = { code: 'PGRST205', message: 'Synthetic missing conversion_events table' }
  const harness = createHarness({ storageError, user: { uid: 'synthetic-member', email: 'synthetic@example.test' } })
  const response = await harness.post()
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { recorded: false, activeCampaignTracked: true })
  assert.equal(harness.calls.campaigns.length, 1)
  assert.equal(harness.calls.errors[0][0], '[Conversion Events] First-party storage failed:')
  assert.equal(harness.calls.errors[0][1], storageError)
})

test('anonymous storage failure never implies successful storage or an AC delivery', async () => {
  const harness = createHarness({ storageError: new Error('Synthetic unavailable storage') })
  const response = await harness.post()
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { recorded: false, activeCampaignTracked: false })
  assert.equal(harness.calls.campaigns.length, 0)
})

test('OS acceptance Preview suppresses all persistence, authentication, rate-limit and marketing work', async () => {
  const harness = createHarness({ environment: { VERCEL_ENV: 'preview', INTELLIGENCE_OS_ADMIN_ENABLED: 'true' } })
  const response = await harness.post({ event: 'income_scenario_completed' })
  assert.equal(response.status, 204)
  assert.equal(await response.text(), '')
  assert.deepEqual(harness.calls, {
    writes: [], reads: [], campaigns: [], completions: [], journeys: [],
    auth: 0, clients: 0, limits: [], errors: [],
  })
})

test('ordinary Preview and Production retain their existing event-storage behavior', async () => {
  for (const environment of [
    { VERCEL_ENV: 'preview', INTELLIGENCE_OS_ADMIN_ENABLED: 'false' },
    { VERCEL_ENV: 'production', INTELLIGENCE_OS_ADMIN_ENABLED: 'true' },
  ]) {
    const harness = createHarness({ environment })
    assert.equal((await harness.post()).status, 200)
    assert.equal(harness.calls.writes.length, 1)
  }
})

test('unsupported or oversized events are rejected before auth, storage, or marketing', async () => {
  for (const [body, headers, status] of [
    [{ event: 'synthetic-unsupported' }, {}, 400],
    [{ eventData: { oversized: 'x'.repeat(8192) } }, {}, 413],
    [{}, { 'content-length': '16385' }, 413],
  ]) {
    const harness = createHarness()
    assert.equal((await harness.post(body, headers)).status, status)
    assert.equal(harness.calls.auth, 0)
    assert.equal(harness.calls.clients, 0)
    assert.equal(harness.calls.writes.length, 0)
    assert.equal(harness.calls.campaigns.length, 0)
  }
})

test('browser requests cannot record paid lifecycle outcomes for anonymous or signed-in callers', async () => {
  for (const event of ['purchase', 'subscription_created', 'subscription_upgraded']) {
    for (const user of [null, { uid: 'synthetic-member', email: 'synthetic@example.test' }]) {
      const harness = createHarness({ user })
      const response = await harness.post({ event, eventData: { plan: 'Pro', value: 99 } })
      assert.equal(response.status, 400, event)
      assert.equal(harness.calls.auth, 0, event)
      assert.equal(harness.calls.clients, 0, event)
      assert.equal(harness.calls.writes.length, 0, event)
      assert.equal(harness.calls.campaigns.length, 0, event)
    }
  }
})

test('paid lifecycle names remain available to the existing authoritative server writers', () => {
  for (const event of ['purchase', 'subscription_created', 'subscription_upgraded']) {
    assert.equal(conversion.isConversionEventName(event), true)
  }
})

test('income completion is available to the authenticated browser route', () => {
  assert.equal(conversion.isConversionEventName('income_scenario_completed'), true)
  assert.equal(conversion.isBrowserConversionEventName('income_scenario_completed'), true)
})

test('checkout handoff diagnostics persist with signed identity, deduplicate and never forward to marketing', async () => {
  const storedRows = new Map()
  const harness = createHarness({ storedRows, user: { uid: 'synthetic-member', email: 'synthetic@example.test' } })
  const payload = { event: 'checkout_handoff', clientEventId: 'event:handoff-fixture', memberUid: 'forged-member',
    occurredAt: new Date().toISOString(), eventData: { handoffContract: 'pricing-handoff-v1',
      handoffId: 'handoff:synthetic-attempt', handoffStatus: 'widget_visible', targetPlan: 'Pro' } }
  for (let i = 0; i < 2; i++) {
    const response = await harness.post(payload)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { recorded: true, activeCampaignTracked: false })
  }
  assert.equal(storedRows.size, 1)
  assert.equal(harness.calls.writes[0].row.member_uid, 'synthetic-member')
  assert.equal(harness.calls.campaigns.length, 0)
  const missing = createHarness({ storageError: new Error('Fixture missing storage') })
  const unavailable = await missing.post(payload)
  assert.equal(unavailable.status, 202)
  assert.equal((await unavailable.json()).recorded, false)
})

test('invalid client identifiers are omitted and cannot replace session-derived identity', async () => {
  const harness = createHarness()
  await harness.post({ clientEventId: 'invalid id', anonymousId: 'x'.repeat(161), sessionId: { forged: true } })
  const { row } = harness.calls.writes[0]
  assert.equal(row.client_event_id, null)
  assert.equal(row.anonymous_id, null)
  assert.equal(row.session_id, null)
  assert.equal(row.member_uid, null)
})

test('rate-limit rejection stops all downstream work and keeps the address out of the key', async () => {
  const rateLimitError = Object.assign(new Error('Rate limit exceeded'), { code: 'RATE_LIMIT_EXCEEDED' })
  const harness = createHarness({ rateLimitError })
  const response = await harness.post({}, { 'x-forwarded-for': '192.0.2.1' })
  assert.equal(response.status, 429)
  assert.match(harness.calls.limits[0], /^conversion:[a-f0-9]{24}$/)
  assert.equal(harness.calls.auth, 0)
  assert.equal(harness.calls.clients, 0)
  assert.equal(harness.calls.campaigns.length, 0)
})

test('rate-limit backend failure is temporary unavailability, not client throttling', async () => {
  const rateLimitError = Object.assign(new Error('Rate limit service unavailable'), {
    code: 'RATE_LIMIT_BACKEND_UNAVAILABLE',
  })
  const harness = createHarness({ rateLimitError })
  const response = await harness.post({}, { 'x-forwarded-for': '192.0.2.2' })

  assert.equal(response.status, 503)
  assert.equal(response.headers.get('retry-after'), '30')
  assert.deepEqual(await response.json(), { error: 'Request protection is temporarily unavailable' })
  assert.equal(harness.calls.auth, 0)
  assert.equal(harness.calls.clients, 0)
  assert.equal(harness.calls.writes.length, 0)
  assert.equal(harness.calls.campaigns.length, 0)
})

test('marked pricing verification persists privately without any ActiveCampaign event', async () => {
  for (const marker of [
    { utm_source: 'verification' }, { utm_medium: 'qa' }, { utm_campaign: 'verification_pricing_422' },
    { first_utm_source: 'synthetic' }, { last_utm_campaign: 'release_validation' },
  ]) {
    const h = createHarness({ user: { uid: 'invented-member', email: 'member@example.test' } })
    const response = await h.post({ event: 'pricing_cta_click', eventData: { sourcePage: '/membership-pricing', ...marker } })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { recorded: true, activeCampaignTracked: false })
    assert.equal(h.storedRows.size, 1)
    assert.equal(h.calls.campaigns.length, 0)
    assert.equal(h.calls.journeys.length, 0)
  }
})

test('browser requests cannot impersonate a signup link or occupy either reserved receipt ID', async () => {
  const h = createHarness()
  assert.equal((await h.post({ event: 'signup_attribution_linked' })).status, 400)
  for (const key of ['outseta-signup:one', 'signup-link:one']) {
    await h.post({ clientEventId: key })
    assert.equal(h.calls.writes.at(-1).row.client_event_id, null)
  }
})
