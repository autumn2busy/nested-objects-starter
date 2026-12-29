import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

const source = readFileSync(new URL('../lib/ac-events.ts', import.meta.url), 'utf8')
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

// Execute the real tracker with synthetic browser storage and a recording fetch.
// No external analytics SDK, credential, browser session, or network is available.
function createHarness({ status = 204, deniedStorage, deniedMethod, rejectFetch = false, search = '?utm_source=example_campaign' } = {}) {
  const requests = []
  const stores = { localStorage: new Map(), sessionStorage: new Map() }
  const window = { location: { pathname: '/membership-pricing', search }, dataLayer: [] }
  const context = { exports: {}, window, URLSearchParams }
  let nextId = 0
  context.crypto = { randomUUID: () => `synthetic-${++nextId}` }
  context.fetch = async (url, options) => {
    requests.push({ url, ...options, body: JSON.parse(options.body) })
    if (rejectFetch) throw new Error('Synthetic network unavailable')
    return { ok: true, status }
  }
  for (const name of Object.keys(stores)) {
    const storage = {
      getItem(key) {
        if (deniedMethod === name) throw new Error('Synthetic storage read denied')
        return stores[name].get(key) ?? null
      },
      removeItem(key) { stores[name].delete(key) },
      setItem(key, value) {
        if (deniedMethod === name) throw new Error('Synthetic storage write denied')
        stores[name].set(key, value)
      },
    }
    const descriptor = {
      get() {
        if (deniedStorage === name) throw new Error('Synthetic storage property denied')
        return storage
      },
    }
    Object.defineProperty(window, name, descriptor)
    Object.defineProperty(context, name, descriptor)
  }
  context.URL = URL
  context.require = name => {
    if (name === './verification-traffic') {
      const qa = { exports: {} }
      vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/verification-traffic.ts', import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText, qa)
      return qa.exports
    }
    const helperContext = { ...context, exports: {} }
    vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../../../packages/acquisition-attribution.ts', import.meta.url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, helperContext)
    return helperContext.exports
  }
  vm.runInNewContext(code, context)
  return { tracker: context.exports, requests, window, stores }
}

test('events retain visitor and session IDs while each delivery receives its own key', () => {
  const harness = createHarness()
  harness.tracker.trackPricingView({ source: 'plan-list' })
  harness.tracker.trackJoinFreeClick({ source: 'free-choice' })
  assert.equal(harness.requests.length, 2)
  const [view, click] = harness.requests
  assert.equal(view.url, '/api/conversion-events')
  assert.equal(view.credentials, 'same-origin')
  assert.equal(view.keepalive, true)
  assert.equal(view.body.event, 'pricing_view')
  assert.equal(click.body.event, 'join_free_click')
  assert.equal(view.body.anonymousId, click.body.anonymousId)
  assert.equal(view.body.sessionId, click.body.sessionId)
  assert.notEqual(view.body.clientEventId, click.body.clientEventId)
  assert.deepEqual(click.body.eventData, {
    sourcePage: '/membership-pricing', utm_source: 'example_campaign', first_utm_source: 'example_campaign', last_utm_source: 'example_campaign', landing_page: '/membership-pricing', source: 'free-choice',
  })
  assert.equal(harness.window.dataLayer.length, 2)
})

test('signup start persists the selected plan as an intent signal', () => {
  const harness = createHarness()
  harness.tracker.trackSignupStarted('Pro')

  assert.equal(harness.requests.length, 1)
  assert.equal(harness.requests[0].body.event, 'signup_started')
  assert.deepEqual(harness.requests[0].body.eventData, {
    sourcePage: '/membership-pricing', utm_source: 'example_campaign', first_utm_source: 'example_campaign', last_utm_source: 'example_campaign', landing_page: '/membership-pricing', plan: 'Pro',
  })
  assert.equal(harness.window.dataLayer[0].event, 'signup_started')
})

for (const storage of ['localStorage', 'sessionStorage']) {
  test(`denied ${storage} property preserves the action and best-effort event delivery`, () => {
    const harness = createHarness({ deniedStorage: storage })
    assert.doesNotThrow(() => harness.tracker.trackPricingCtaClick({ source: 'plan-choice' }))
    assert.equal(harness.requests.length, 1)
    assert.equal(harness.requests[0].body.event, 'pricing_cta_click')
    assert.match(harness.requests[0].body.anonymousId, /^anon:/)
    assert.match(harness.requests[0].body.sessionId, /^session:/)
    assert.equal(harness.window.dataLayer.length, 1)
  })

  test(`denied ${storage} methods preserve fallback event delivery`, () => {
    const harness = createHarness({ deniedMethod: storage })
    assert.doesNotThrow(() => harness.tracker.trackPricingView())
    assert.equal(harness.requests.length, 1)
    assert.equal(harness.window.dataLayer.length, 1)
  })
}

test('a rejected first-party request does not surface an unhandled rejection to the action', async () => {
  const harness = createHarness({ rejectFetch: true })
  assert.doesNotThrow(() => harness.tracker.trackJoinFreeClick())
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(harness.requests.length, 1)
  assert.equal(harness.window.dataLayer.length, 1)
})

test('server-side calls do not attempt browser access or event delivery', () => {
  const context = { exports: {}, require: () => ({}) }
  vm.runInNewContext(code, context)
  assert.doesNotThrow(() => context.exports.trackPricingView())
})

test('verification preserves private receipts while suppressing dataLayer and direct gtag forwarding', () => {
  const h = createHarness({ search: '?utm_source=verification&utm_campaign=pricing_qa' })
  const ga = []
  h.window.gtag = (...args) => ga.push(args)
  h.tracker.trackPricingCtaClick({ plan: 'Pro' })
  h.tracker.trackGa4Event('upgrade_clicked', { plan: 'Pro' })
  assert.equal(h.requests.length, 1)
  assert.equal(h.requests[0].body.event, 'pricing_cta_click')
  assert.equal(h.requests[0].body.eventData.utm_source, 'verification')
  assert.equal(ga.length, 0)
  assert.equal(h.window.dataLayer.length, 0)
})

test('an authenticated return links only the pending signup pointer and consumes it once', async () => {
  const { tracker, requests, stores } = createHarness()
  tracker.trackSignupStarted('Free')
  const { clientEventId: eventId, anonymousId } = requests[0].body
  stores.sessionStorage.clear()
  assert.equal(await tracker.linkPendingSignup(), 'done')
  assert.equal(requests[1].url, '/api/signup-attribution')
  assert.deepEqual(requests[1].body, { eventId, anonymousId })
  assert.equal(requests[1].credentials, 'same-origin')
  await tracker.linkPendingSignup()
  assert.equal(requests.length, 2)
})

test('expired, changed-browser, QA and storage-denied signups never submit a link', async () => {
  for (const mode of ['expired', 'changed', 'qa', 'denied']) {
    const { tracker, requests, stores } = createHarness({
      deniedStorage: mode === 'denied' ? 'localStorage' : undefined,
      search: mode === 'qa' ? '?utm_source=verification' : '',
    })
    tracker.trackSignupStarted('Free')
    const key = 'nested_objects_pending_signup_v1'
    if (mode === 'expired') stores.localStorage.set(key, JSON.stringify({ ...JSON.parse(stores.localStorage.get(key)), startedAt: 1 }))
    if (mode === 'changed') stores.localStorage.set('nested_objects_anonymous_id', 'another')
    await tracker.linkPendingSignup()
    assert.equal(requests.length, 1, mode)
  }
})

test('a delayed webhook keeps the pointer for the next bounded attempt', async () => {
  const { tracker, requests } = createHarness({ status: 202 })
  tracker.trackSignupStarted('Pro')
  assert.equal(await tracker.linkPendingSignup(), 'retry')
  await tracker.linkPendingSignup()
  assert.deepEqual(requests[1].body, requests[2].body)
})

test('overlapping signups in separate tabs do not attach one visitor to another', async () => {
  const { tracker, requests, stores } = createHarness()
  tracker.trackSignupStarted('Free')
  stores.sessionStorage.clear()
  tracker.trackSignupStarted('Free')
  await tracker.linkPendingSignup()
  assert.equal(requests.length, 2)
})

test('logout clears pending signup, anonymous identifiers and both campaign touches', async () => {
  const { tracker, requests, stores, window } = createHarness()
  tracker.trackSignupStarted('Free')
  window.location.search = ''
  stores.localStorage.set('unrelated','keep')
  tracker.clearSignupJourney()
  await tracker.linkPendingSignup()
  assert.equal(requests.length, 1)
  assert.equal(stores.localStorage.get('unrelated'), 'keep')
  tracker.trackSignupStarted('Free')
  assert.notEqual(requests[0].body.anonymousId,requests[1].body.anonymousId)
  assert.notEqual(requests[0].body.sessionId,requests[1].body.sessionId)
  assert.equal(requests[1].body.eventData.first_utm_source,undefined)
})
