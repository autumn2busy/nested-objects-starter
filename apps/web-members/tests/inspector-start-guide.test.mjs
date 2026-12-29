import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'

// Render the actual TSX with synthetic hooks and dependencies. No SDK, storage,
// network, account, database, or marketing integration is accessed by this suite.
const element = (type, props = {}) => ({ type, props })
const jsxRuntime = { jsx: element, jsxs: element, Fragment: 'synthetic-fragment' }
const icons = new Proxy({}, { get: (_, name) => props => element('svg', { ...props, 'data-icon': name }) })
const link = { default: props => element('a', props) }
const commonImports = { 'react/jsx-runtime': jsxRuntime, 'next/link': link, 'lucide-react': icons }

function load(relativePath, imports = {}, globals = {}) {
  const source = readFileSync(new URL(relativePath, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const exports = {}
  vm.runInNewContext(code, {
    exports,
    console: { warn() {}, error() {} },
    require(name) {
      const value = { ...commonImports, ...imports }[name]
      assert.ok(value, `Unexpected component import: ${name}`)
      return value
    },
    ...globals,
  })
  return exports
}

function expand(node) {
  if (Array.isArray(node)) return node.flatMap(child => expand(child))
  if (node == null || typeof node === 'boolean') return null
  if (typeof node !== 'object') return node
  if (typeof node.type === 'function') return expand(node.type(node.props))
  return { ...node, props: { ...node.props, children: expand(node.props.children) } }
}

function nodes(tree, predicate) {
  if (Array.isArray(tree)) return tree.flatMap(node => nodes(node, predicate))
  if (tree == null || typeof tree !== 'object') return []
  return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props.children, predicate)]
}

function content(tree) {
  if (Array.isArray(tree)) return tree.map(content).join(' ')
  if (tree == null) return ''
  if (typeof tree === 'object') return content(tree.props.children)
  return String(tree)
}

const { InspectorStartGuide } = load('../components/onboarding/inspector-start-guide.tsx')
const guideImport = { InspectorStartGuide }

function createHarness(relativePath, exportName, initialAuth = {}, navigation = {}) {
  const hooks = []
  const sideEffects = { requests: [], statusReads: [], signupCompleted: [], analytics: [], sdkReads: 0, logins: 0, timers: [] }
  let auth = { isLoading: false, isAuthenticated: false, ...initialAuth }
  let conversionResponder = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ recorded: true, activeCampaignTracked: false }),
  })
  let statusResponder = async () => ({ status: 200, json: async () => ({
    status: 'not_recorded', recorded: false, source: null, confirmationRequired: true,
  }) })
  let confirmationResponder = async () => ({ status: 200, json: async () => ({ recorded: true,
    routing: { status: 'disabled', code: 'disabled', recoveryRequired: false, automaticRetry: false },
  }) })
  let cursor = 0
  let dirty = false
  let pendingEffects = []
  let tree
  let props
  const sameDependencies = (previous, next) => previous && next
    && previous.length === next.length && previous.every((value, index) => Object.is(value, next[index]))
  function hook(kind, initial) {
    const index = cursor++
    if (!hooks[index]) hooks[index] = { kind, ...initial() }
    assert.equal(hooks[index].kind, kind)
    return hooks[index]
  }
  const react = {
    useState(initial) {
      const state = hook('state', () => ({ value: typeof initial === 'function' ? initial() : initial }))
      state.setter ??= update => {
        const next = typeof update === 'function' ? update(state.value) : update
        if (!Object.is(next, state.value)) {
          state.value = next
          dirty = true
        }
      }
      return [state.value, state.setter]
    },
    useRef(initial) { return hook('ref', () => ({ value: { current: initial } })).value },
    useEffect(effect, dependencies) {
      const state = hook('effect', () => ({}))
      if (!sameDependencies(state.dependencies, dependencies)) {
        state.dependencies = dependencies
        pendingEffects.push({ state, effect })
      }
    },
  }
  const { [exportName]: Component } = load(relativePath, {
    react,
    './inspector-start-guide': guideImport,
    '@/components/onboarding/inspector-start-guide': guideImport,
    '@/components/auth-provider': { useAuth: () => ({ ...auth, login: () => { sideEffects.logins += 1 } }) },
    '@/lib/ac-events': { trackSignupCompleted: plan => sideEffects.signupCompleted.push(plan) },
    '@/lib/plan-config': { PLAN_UIDS: { FREE: 'L9nbKV9Z' } },
  }, {
    document: navigation.document,
    window: {
      location: navigation.location,
      open: navigation.open,
      Outseta: { getUser() { sideEffects.sdkReads += 1; return { FullName: 'Synthetic Inspector', Email: 'synthetic@example.invalid' } } },
      gtag: (...args) => sideEffects.analytics.push(args),
      setTimeout: (callback, delay) => { sideEffects.timers.push({ callback, delay }); return sideEffects.timers.length },
    },
    fetch: async (url, options) => {
      if (url === '/api/lifecycle-email-consent' && options.method === 'GET') {
        sideEffects.statusReads.push({ url, options })
        return statusResponder()
      }
      sideEffects.requests.push({ url, options })
      if (url === '/api/lifecycle-email-consent') return confirmationResponder()
      if (url === '/api/conversion-events') return conversionResponder()
      return { ok: true, status: 200, json: async () => ({}) }
    },
  })

  function render(nextProps = props) {
    props = nextProps
    cursor = 0
    dirty = false
    tree = expand(Component(props))
    return tree
  }

  return {
    render,
    get tree() { return tree },
    sideEffects,
    setAuth(next) { auth = { ...auth, ...next } },
    setConversionResponder(next) { conversionResponder = next },
    setStatusResponder(next) { statusResponder = next },
    setConfirmationResponder(next) { confirmationResponder = next },
    async settle() {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const effects = pendingEffects
        pendingEffects = []
        for (const { state, effect } of effects) {
          state.cleanup?.()
          state.cleanup = effect()
        }
        // Drain the full fetch -> JSON -> state promise chain before deciding
        // that the component is settled. Deliberately pending reads remain pending.
        await new Promise(resolve => setImmediate(resolve))
        if (dirty) render()
        else if (pendingEffects.length === 0) return tree
      }
      assert.fail('Synthetic component did not settle')
    },
  }
}

test('shared inspector guide starts with the approved private profile inputs and first-value milestone', () => {
  const tree = expand(InspectorStartGuide())
  const links = nodes(tree, node => node.type === 'a')
  assert.deepEqual(links.map(node => node.props.href), ['/profile', '/tools/income-calculator', '/hiring-firms', '/roles/inspector'])
  assert.match(content(links[0]), /Complete my private profile/)
  assert.match(content(tree), /headline and bio/)
  assert.match(content(tree), /city and state/)
  assert.match(content(tree), /experience level/)
  assert.match(content(tree), /Primary Services/)
  assert.match(content(tree), /at least one Service Type You Offer/)
  assert.match(content(tree), /profile stays private to you/)
  assert.match(content(tree), /one Income Scenarios calculation/)
  assert.match(content(tree), /On Free, preview up to three firms without search or filters/)
  assert.equal(nodes(tree, node => node.type === 'h2').length, 1)
  assert.equal(nodes(tree, node => node.type === 'h3').length, 3)
  assert.equal(nodes(tree, node => node.type === 'button').length, 0)
  assert.ok(links.every(node => !/^\/members(?:\/|$)/.test(node.props.href)))
  const toolLinks = links.filter(node => node.props.href.startsWith('/tools/'))
  assert.equal(toolLinks.length, 1, 'the only tool next action is included on Free')
  assert.equal(content(toolLinks[0]).trim(), 'Open income calculator')
  assert.match(content(tree), /Included on Free\. Compare your own fees, mileage, and costs/)
  assert.match(toolLinks[0].props.className, /min-h-11/)
  assert.match(toolLinks[0].props.className, /focus-visible:outline-2/)
})

test('the guide calculator destination keeps real server gates for visitors, unknown plans and every recognized plan', async () => {
  const planConfig = load('../lib/plan-config.ts')
  const toolAccess = load('../lib/member-tool-access.ts', { './plan-config': planConfig })
  let user = null
  const { default: IncomeCalculatorPage } = load('../app/tools/income-calculator/page.tsx', {
    'next/navigation': { redirect: url => { throw new Error(`redirect:${url}`) } },
    '@/lib/auth-server': { getCurrentUser: async () => user },
    '@/lib/member-tool-access': toolAccess,
    '../_components/ToolAccessMessage': { ToolAccessMessage: props => element('aside', { children: props.title }) },
    './IncomeScenarioCalculator': { IncomeScenarioCalculator: () => element('div', { 'data-calculator': true }) },
  })
  const calculatorLink = nodes(expand(InspectorStartGuide()), node => node.type === 'a')
    .find(node => node.props.href === '/tools/income-calculator')
  assert.ok(calculatorLink, 'the guide points directly at the guarded calculator page')
  await assert.rejects(IncomeCalculatorPage(), /redirect:https:\/\/nested-objects\.outseta\.com\/auth\?widgetMode=login/)
  for (const planUid of [null, 'unknown-plan', ...Object.values(planConfig.PLAN_UIDS)]) {
    user = { 'outseta:planUid': planUid }
    const tree = expand(await IncomeCalculatorPage())
    const recognizedPlan = Object.values(planConfig.PLAN_UIDS).includes(planUid)
    assert.equal(nodes(tree, node => node.props['data-calculator'] === true).length, recognizedPlan ? 1 : 0, `${planUid}`)
    if (!recognizedPlan) assert.match(content(tree), /could not confirm an eligible member plan/)
  }
})

test('onboarding guide can hide and reopen without completion, persistence, or marketing side effects', async () => {
  const harness = createHarness('../components/onboarding/onboarding-widget.tsx', 'OnboardingWidget')
  harness.render()
  let button = nodes(harness.tree, node => node.type === 'button')[0]
  assert.equal(button.props.type, 'button')
  assert.equal(button.props['aria-expanded'], true)
  assert.equal(content(button), 'Hide for now')
  assert.equal(nodes(harness.tree, node => node.type === 'a').length, 4)
  button.props.onClick()
  harness.render()
  button = nodes(harness.tree, node => node.type === 'button')[0]
  assert.equal(button.props['aria-expanded'], false)
  assert.equal(content(button), 'Show getting-started guide')
  assert.equal(nodes(harness.tree, node => node.type === 'a').length, 0)
  button.props.onClick()
  harness.render()
  await harness.settle()
  assert.equal(nodes(harness.tree, node => node.type === 'a').length, 4)
  assert.deepEqual(harness.sideEffects, { requests: [], statusReads: [], signupCompleted: [], analytics: [], sdkReads: 0, logins: 0, timers: [] })
  assert.doesNotMatch(content(harness.tree), /Mark all as done|Saving\.\.\./)
  const source = readFileSync(new URL('../components/onboarding/onboarding-widget.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /completeOnboardingAction|localStorage|sessionStorage|\bfetch\s*\(/)
})

test('the dashboard keeps the Free email option above the guide, even after hiding or finishing the guide', () => {
  const free = { isAuthenticated: true, planUid: 'L9nbKV9Z' }
  const widget = createHarness('../components/onboarding/onboarding-widget.tsx', 'OnboardingWidget', free)
  const { DashboardView } = load('../components/dashboard/dashboard-view.tsx', {
    react: { useState: initial => [initial, () => {}], useEffect() {} },
    '@/lib/plan-config': load('../lib/plan-config.ts'),
    '@/components/auth-provider': { useAuth: () => free },
    '@/components/onboarding/onboarding-widget': { OnboardingWidget: props => widget.render(props) },
    '@/components/ui/card': { Card: 'div', CardContent: 'div', CardHeader: 'div', CardTitle: 'div' },
    '@/components/dashboard/QuickActions': { QuickActions: 'aside' },
    '@/components/IndustryNews': { IndustryNews: 'aside' },
  })
  const href = '/welcome#lifecycle-email-heading'
  const dashboard = showOnboarding => expand(DashboardView({ showOnboarding }))
  const visible = dashboard(true)
  assert.equal(nodes(visible, node => node.type === 'a')[0].props.href, href)
  assert.match(content(visible), /Review optional emails/)
  assert.match(content(visible), /Complete my private profile/)
  nodes(visible, node => node.type === 'button' && content(node) === 'Hide for now')[0].props.onClick()
  for (const tree of [dashboard(true), dashboard(false)]) {
    assert.equal(nodes(tree, node => node.props.href === href).length, 1)
    assert.doesNotMatch(content(tree), /Complete my private profile/)
  }
  assert.doesNotMatch(content(dashboard(false)), /Show getting-started guide|Hide for now/)
  assert.deepEqual(widget.sideEffects.requests, [])
  assert.deepEqual(widget.sideEffects.statusReads, [])
})

test('only signed-in Free members get a voluntary email link without sign-up tracking or enrollment', async () => {
  const free = { isAuthenticated: true, planUid: 'L9nbKV9Z' }
  for (const auth of [
    { ...free, isLoading: true }, { ...free, isAuthenticated: false },
    { ...free, planUid: null }, { ...free, planUid: 'rQVqlLm6' }, { ...free, planUid: 'EWBk3dmr' }, free,
  ]) {
    const widget = createHarness('../components/onboarding/onboarding-widget.tsx', 'OnboardingWidget', auth)
    widget.render()
    await widget.settle()
    const links = nodes(widget.tree, node => node.type === 'a' && node.props.href?.startsWith('/welcome'))
    assert.equal(links.length, auth === free ? 1 : 0)
    assert.deepEqual(widget.sideEffects.requests, [])
    if (auth !== free) {
      assert.equal(widget.render({ showGuide: false }), null)
      continue
    }
    assert.equal(links[0].props.prefetch, false)
    assert.equal(links[0].props.href, '/welcome#lifecycle-email-heading')
    const scrolled = []
    const welcome = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', { isLoading: true }, {
      location: new URL(links[0].props.href, 'https://example.invalid'),
      document: { getElementById: id => ({ scrollIntoView: () => scrolled.push(id) }) },
    })
    welcome.render({ isNewUser: false })
    await welcome.settle()
    assert.deepEqual(scrolled, [])
    welcome.setAuth({ ...free, isLoading: false })
    welcome.render()
    await welcome.settle()
    assert.deepEqual(scrolled, ['lifecycle-email-heading'])
    assert.equal(nodes(welcome.tree, node => node.props.id === 'lifecycle-email-heading').length, 1)
    assert.equal(welcome.sideEffects.statusReads.length, 1)
    assert.deepEqual(welcome.sideEffects.requests, [])
    assert.deepEqual(welcome.sideEffects.signupCompleted, [])
    assert.deepEqual(welcome.sideEffects.analytics, [])
  }
})

test('welcome waits for auth without announcing an active account or firing signup effects', async () => {
  for (const isNewUser of [false, true]) {
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', { isLoading: true })
    harness.render({ isNewUser })
    await harness.settle()
    assert.ok(nodes(harness.tree, node => node.props.role === 'status').length > 0)
    assert.doesNotMatch(content(harness.tree), /Your member hub is ready|Account created|Your free member account is ready/)
    assert.equal(nodes(harness.tree, node => node.type === 'a' && node.props.href === '/hiring-firms').length, 0)
    assert.equal(harness.sideEffects.requests.length, 0)
    assert.equal(harness.sideEffects.analytics.length, 0)
    assert.equal(harness.sideEffects.signupCompleted.length, 0)
    assert.equal(harness.sideEffects.sdkReads, 0)
  }
})

test('signed-out welcome offers login and distinguishes new-user confirmation without claiming readiness', async () => {
  for (const isNewUser of [false, true]) {
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation')
    harness.render({ isNewUser })
    await harness.settle()
    assert.doesNotMatch(content(harness.tree), /Your member hub is ready|Account created|Your free member account is ready|Your account is reserved/)
    if (isNewUser) assert.match(content(harness.tree), /confirmation|confirm|email/i)
    const buttons = nodes(harness.tree, node => node.type === 'button' && /log\s?in/i.test(content(node)))
    assert.equal(buttons.length, 1)
    buttons[0].props.onClick()
    assert.equal(harness.sideEffects.logins, 1)
    assert.equal(nodes(harness.tree, node => node.type === 'a' && node.props.href === '/hiring-firms').length, 0)
    assert.equal(harness.sideEffects.requests.length, 0)
    assert.equal(harness.sideEffects.analytics.length, 0)
    assert.equal(harness.sideEffects.signupCompleted.length, 0)
    assert.equal(harness.sideEffects.sdkReads, 0)
  }
})

test('authenticated welcome renders shared first-value guide without new-user marketing for returning members', async () => {
  const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', { isAuthenticated: true })
  harness.render({ isNewUser: false })
  await harness.settle()
  const links = nodes(harness.tree, node => node.type === 'a').map(node => node.props.href)
  for (const href of ['/hiring-firms', '/tools/income-calculator', '/roles/inspector', '/profile']) assert.ok(links.includes(href))
  assert.match(content(harness.tree), /Synthetic Inspector/)
  assert.match(content(harness.tree), /Save your experience and interests in your private profile/)
  assert.match(content(harness.tree), /complete one Income Scenarios calculation/)
  assert.match(content(harness.tree), /Your profile stays private to you/)
  assert.equal(harness.sideEffects.requests.length, 0)
  assert.equal(harness.sideEffects.signupCompleted.length, 0)
  assert.equal(harness.sideEffects.analytics.length, 0)
})

test('authenticated new-member welcome preserves existing signup and activation effects once per mount', async () => {
  const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', {
    isAuthenticated: true,
    planUid: 'L9nbKV9Z',
  })
  harness.render({ isNewUser: true })
  await harness.settle()
  harness.render({ isNewUser: true })
  await harness.settle()
  assert.equal(harness.sideEffects.analytics.length, 1)
  assert.equal(harness.sideEffects.analytics[0][0], 'event')
  assert.equal(harness.sideEffects.analytics[0][1], 'sign_up')
  assert.deepEqual(harness.sideEffects.signupCompleted, ['free'])
  assert.equal(harness.sideEffects.requests.length, 1)
  assert.equal(harness.sideEffects.requests[0].url, '/api/ac/tag')
  assert.equal(harness.sideEffects.requests[0].options.method, 'POST')
  assert.deepEqual(JSON.parse(harness.sideEffects.requests[0].options.body), { tag: 'member-activated' })
  assert.equal(harness.sideEffects.requests.filter(request => request.url === '/api/conversion-events').length, 0)
})

test('authenticated Free welcome requires an unchecked deliberate choice before recording a request', async () => {
  const opened = []
  const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', {
    isAuthenticated: true,
    planUid: 'L9nbKV9Z',
  }, { open: (...args) => opened.push(args) })
  harness.render({ isNewUser: false })
  await harness.settle()

  let checkbox = nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox')[0]
  let submit = nodes(harness.tree, node => node.type === 'button' && node.props.type === 'submit')[0]
  assert.ok(checkbox)
  assert.equal(checkbox.props.checked, false)
  assert.equal(submit.props.disabled, true)
  assert.match(content(harness.tree), /Free account without signing up for emails/i)
  assert.match(content(harness.tree), /occasional membership offers from Nested Objects. I can unsubscribe anytime/i)
  assert.match(content(harness.tree), /Saving your request alone does not subscribe you/i)
  assert.match(content(submit), /Save and open confirmation form/)
  const actions = nodes(harness.tree, node => node.type === 'input' || node.props.href === '/profile')
  assert.equal(actions[0], checkbox)
  assert.equal(actions[1].props.href, '/profile')
  await nodes(harness.tree, node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} })
  assert.equal(harness.sideEffects.requests.length, 0)

  checkbox.props.onChange({ target: { checked: true } })
  harness.render({ isNewUser: false })
  checkbox = nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox')[0]
  submit = nodes(harness.tree, node => node.type === 'button' && node.props.type === 'submit')[0]
  assert.equal(checkbox.props.checked, true)
  assert.equal(submit.props.disabled, false)
  assert.equal(harness.sideEffects.requests.length, 0, 'checking alone never records a request')
  assert.deepEqual(opened, [])

  const form = nodes(harness.tree, node => node.type === 'form')[0]
  let prevented = false
  await form.props.onSubmit({ preventDefault() { prevented = true } })
  harness.render({ isNewUser: false })
  assert.equal(prevented, true)
  assert.equal(harness.sideEffects.requests.length, 1)
  assert.equal(harness.sideEffects.requests[0].url, '/api/conversion-events')
  assert.deepEqual(JSON.parse(harness.sideEffects.requests[0].options.body), {
    event: 'lifecycle_email_consent_requested',
  })
  assert.equal(harness.sideEffects.requests[0].options.credentials, 'same-origin')
  assert.equal(nodes(harness.tree, node => node.props.role === 'status').length, 1)
  assert.match(content(harness.tree), /Request recorded/i)
  assert.match(content(harness.tree), /complete the confirmation form/i)
  assert.match(content(harness.tree), /Both steps are required for email updates/i)
  assert.deepEqual(opened, [['https://awilliams.activehosted.com/f/90', '_blank', 'noopener,noreferrer']])
  const confirmationLink = nodes(harness.tree, node => node.type === 'a' && node.props.href === 'https://awilliams.activehosted.com/f/90')[0]
  assert.ok(confirmationLink)
  assert.equal(confirmationLink.props.target, '_blank')
  assert.equal(confirmationLink.props.rel, 'noopener noreferrer')
})

test('a double click opens at most one blank form after the matching receipt and preserves a fallback link', async () => {
  for (const changeAccount of [false, true]) {
    let release
    const opened = []
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', {
      isAuthenticated: true, planUid: 'L9nbKV9Z', user: { sub: 'member-a' },
    }, { open: url => { opened.push(url); throw new Error('Synthetic popup block') } })
    harness.setConversionResponder(() => new Promise(resolve => { release = resolve }))
    harness.render({ isNewUser: false })
    await harness.settle()
    nodes(harness.tree, node => node.props.type === 'checkbox')[0].props.onChange({ target: { checked: true } })
    harness.render()
    const submit = nodes(harness.tree, node => node.type === 'form')[0].props.onSubmit
    const pending = submit({ preventDefault() {} })
    const duplicate = submit({ preventDefault() {} })
    assert.equal(harness.sideEffects.requests.length, 1)
    assert.deepEqual(opened, [])
    if (changeAccount) {
      harness.setAuth({ user: { sub: 'member-b' } })
      harness.render()
      await harness.settle()
    }
    release({ status: 200, json: async () => ({ recorded: true }) })
    await Promise.all([pending, duplicate])
    harness.render()
    const formUrl = 'https://awilliams.activehosted.com/f/90'
    assert.deepEqual(opened, changeAccount ? [] : [formUrl])
    assert.equal(nodes(harness.tree, node => node.props.href === formUrl).length, changeAccount ? 0 : 1)
    assert.equal(nodes(harness.tree, node => node.props.role === 'alert').length, 0)
    assert.equal(harness.sideEffects.requests.length, 1)
    if (changeAccount) assert.equal(nodes(harness.tree, node => node.props.type === 'checkbox')[0].props.checked, false)
  }
})

test('welcome never presents the Free lifecycle choice for signed-out, loading, paid, or unknown plans', async () => {
  for (const auth of [
    { isLoading: true, isAuthenticated: false, planUid: null },
    { isLoading: false, isAuthenticated: false, planUid: null },
    { isLoading: false, isAuthenticated: true, planUid: null },
    { isLoading: false, isAuthenticated: true, planUid: 'rQVqlLm6' },
  ]) {
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', auth)
    harness.render({ isNewUser: false })
    await harness.settle()
    assert.equal(nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox').length, 0)
    assert.equal(harness.sideEffects.statusReads.length, 0)
    assert.equal(
      harness.sideEffects.requests.filter(request => request.url === '/api/conversion-events').length,
      0,
    )
  }
})

test('welcome treats 202, 204, malformed, and failed consent responses as unrecorded', async () => {
  const responses = [
    async () => ({ status: 202, json: async () => ({ recorded: false }) }),
    async () => ({ status: 204, json: async () => { throw new Error('No body') } }),
    async () => ({ status: 200, json: async () => ({ recorded: false }) }),
    async () => { throw new Error('Synthetic network failure') },
  ]

  for (const responder of responses) {
    const opened = []
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', {
      isAuthenticated: true,
      planUid: 'L9nbKV9Z',
    }, { open: url => opened.push(url) })
    harness.setConversionResponder(responder)
    harness.render({ isNewUser: false })
    await harness.settle()
    let checkbox = nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox')[0]
    checkbox.props.onChange({ target: { checked: true } })
    harness.render({ isNewUser: false })
    const form = nodes(harness.tree, node => node.type === 'form')[0]
    await form.props.onSubmit({ preventDefault() {} })
    harness.render({ isNewUser: false })

    assert.equal(nodes(harness.tree, node => node.props.role === 'status').length, 0)
    assert.equal(nodes(harness.tree, node => node.props.role === 'alert').length, 1)
    assert.match(content(harness.tree), /could not confirm that your request was saved/i)
    assert.deepEqual(opened, [])
    assert.equal(nodes(harness.tree, node => node.props.href === 'https://awilliams.activehosted.com/f/90').length, 0)
    checkbox = nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox')[0]
    assert.equal(checkbox.props.checked, true, 'the member can retry without the UI claiming success')
  }
})

test('saved signup and welcome requests proceed to explicit confirmation without a second request', async () => {
  for (const source of ['signup', 'welcome']) {
    const opened = []
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', {
      isAuthenticated: true, planUid: 'L9nbKV9Z',
    }, { open: url => opened.push(url) })
    harness.setStatusResponder(async () => ({ status: 200, json: async () => ({
      status: 'recorded', recorded: true, source, confirmationRequired: true,
    }) }))
    harness.render({ isNewUser: false })
    assert.match(content(harness.tree), /Checking your saved email request/)
    await harness.settle()
    assert.match(content(harness.tree), /Request recorded/)
    assert.equal(nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox').length, 0)
    assert.equal(nodes(harness.tree, node => node.type === 'a' && node.props.href === 'https://awilliams.activehosted.com/f/90').length, 1)
    assert.equal(harness.sideEffects.requests.length, 0, 'status read cannot send or write consent')
    assert.deepEqual(opened, [], 'status read never opens an external form')
    assert.equal(harness.sideEffects.statusReads.length, 1)
    assert.equal(harness.sideEffects.statusReads[0].options.method, 'GET')
    assert.equal(harness.sideEffects.statusReads[0].options.credentials, 'same-origin')
    assert.equal(harness.sideEffects.statusReads[0].options.cache, 'no-store')
    assert.equal(harness.sideEffects.statusReads[0].options.body, undefined)
  }
})

test('unavailable and inconsistent receipt reads remain unknown and allow a safe retry', async () => {
  for (const responder of [
    async () => { throw new Error('network') },
    async () => ({ status: 404, json: async () => ({}) }),
    async () => ({ status: 503, json: async () => ({ status: 'unavailable', recorded: false, source: null, confirmationRequired: true }) }),
    async () => ({ status: 200, json: async () => ({ status: 'recorded', recorded: false, source: 'signup', confirmationRequired: true }) }),
    async () => ({ status: 200, json: async () => ({ status: 'recorded', recorded: true, source: 'profile', confirmationRequired: true }) }),
    async () => ({ status: 200, json: async () => ({ status: 'not_recorded', recorded: false, source: null }) }),
    async () => ({ status: 200, json: async () => { throw new Error('invalid JSON') } }),
  ]) {
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', { isAuthenticated: true, planUid: 'L9nbKV9Z' })
    harness.setStatusResponder(responder)
    harness.render({ isNewUser: false })
    await harness.settle()
    assert.match(content(harness.tree), /could not check your saved email request/)
    assert.equal(nodes(harness.tree, node => node.type === 'form').length, 0)
    assert.equal(nodes(harness.tree, node => node.props.href === 'https://awilliams.activehosted.com/f/90').length, 0)
    assert.equal(harness.sideEffects.requests.length, 0)
    harness.setStatusResponder(async () => ({ status: 200, json: async () => ({ status: 'not_recorded', recorded: false, source: null, confirmationRequired: true }) }))
    nodes(harness.tree, node => node.type === 'button' && content(node) === 'Check again')[0].props.onClick()
    harness.render()
    await harness.settle()
    assert.equal(nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox')[0].props.checked, false)
    assert.equal(harness.sideEffects.requests.length, 0)
  }
})

test('a late saved request cannot carry into another member or subscription cycle', async () => {
  let release
  const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', {
    isAuthenticated: true, planUid: 'L9nbKV9Z', user: { sub: 'person-a', 'outseta:subscriptionUid': 'cycle-a' },
  })
  harness.setStatusResponder(() => new Promise(resolve => { release = resolve }))
  harness.render({ isNewUser: false })
  await harness.settle()
  harness.setAuth({ user: { sub: 'person-b', 'outseta:subscriptionUid': 'cycle-b' } })
  harness.setStatusResponder(async () => ({ status: 200, json: async () => ({ status: 'not_recorded', recorded: false, source: null, confirmationRequired: true }) }))
  harness.render()
  await harness.settle()
  release({ status: 200, json: async () => ({ status: 'recorded', recorded: true, source: 'signup', confirmationRequired: true }) })
  await harness.settle()
  assert.doesNotMatch(content(harness.tree), /Request recorded/)
  assert.equal(nodes(harness.tree, node => node.type === 'input' && node.props.type === 'checkbox')[0].props.checked, false)
  assert.equal(harness.sideEffects.requests.length, 0)
})

test('confirmation checks require a deliberate action and distinguish received from confirmed', async () => {
  for (const [status, recoveryRequired, expected] of [
    ['disabled', false, /verification is not yet available/],
    ['delivered', false, /does not confirm an email subscription/],
    ['withheld', false, /could not establish onboarding eligibility/],
    ['failed', true, /Contact support before trying again/],
    ['delivered', true, /Contact support before trying again/],
  ]) {
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', { isAuthenticated: true, planUid: 'L9nbKV9Z' })
    harness.setStatusResponder(async () => ({ status: 200, json: async () => ({ status: 'recorded', recorded: true, source: 'signup', confirmationRequired: true }) }))
    harness.setConfirmationResponder(async () => ({ status: status === 'failed' ? 503 : 200, json: async () => ({ recorded: true,
      routing: { status, code: 'synthetic', recoveryRequired, automaticRetry: false },
    }) }))
    harness.render({ isNewUser: false })
    await harness.settle()
    assert.equal(harness.sideEffects.requests.length, 0)
    const check = nodes(harness.tree, node => node.type === 'button' && content(node) === 'Check my email confirmation')[0]
    assert.ok(check)
    await check.props.onClick()
    harness.render()
    await harness.settle()
    assert.equal(harness.sideEffects.requests.length, 1)
    assert.equal(harness.sideEffects.requests[0].url, '/api/lifecycle-email-consent')
    assert.equal(harness.sideEffects.requests[0].options.method, 'POST')
    assert.equal(harness.sideEffects.requests[0].options.credentials, 'same-origin')
    assert.equal(harness.sideEffects.requests[0].options.body, undefined)
    assert.match(content(harness.tree), expected)
    assert.doesNotMatch(content(harness.tree), /You are subscribed|Your email is confirmed|onboarding is active/i)
    if (recoveryRequired) assert.equal(nodes(harness.tree, node => node.type === 'button' && content(node) === 'Check my email confirmation')[0].props.disabled, true)
    harness.render()
    await harness.settle()
    assert.equal(harness.sideEffects.requests.length, 1, 'no automatic retry')
  }
})

test('an interrupted or malformed confirmation check stays unknown without an automatic retry', async () => {
  for (const responder of [
    async () => { throw new Error('network') },
    async () => ({ status: 429, json: async () => ({}) }),
    async () => ({ status: 200, json: async () => ({ recorded: true, routing: { status: 'delivered', automaticRetry: true, recoveryRequired: false } }) }),
    async () => ({ status: 200, json: async () => ({ recorded: true, routing: { status: 'unexpected', automaticRetry: false, recoveryRequired: false } }) }),
  ]) {
    const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', { isAuthenticated: true, planUid: 'L9nbKV9Z' })
    harness.setStatusResponder(async () => ({ status: 200, json: async () => ({ status: 'recorded', recorded: true, source: 'welcome', confirmationRequired: true }) }))
    harness.setConfirmationResponder(responder)
    harness.render({ isNewUser: false })
    await harness.settle()
    await nodes(harness.tree, node => node.type === 'button' && content(node) === 'Check my email confirmation')[0].props.onClick()
    harness.render()
    await harness.settle()
    assert.match(content(harness.tree), /could not check your onboarding request/)
    assert.doesNotMatch(content(harness.tree), /check was received/)
    assert.equal(harness.sideEffects.requests.length, 1)
  }
})

test('late confirmation results are discarded after changing the subscription cycle', async () => {
  let release
  const harness = createHarness('../app/welcome/WelcomeActivation.tsx', 'WelcomeActivation', {
    isAuthenticated: true, planUid: 'L9nbKV9Z', user: { sub: 'person-a', 'outseta:subscriptionUid': 'cycle-a' },
  })
  harness.setStatusResponder(async () => ({ status: 200, json: async () => ({ status: 'recorded', recorded: true, source: 'signup', confirmationRequired: true }) }))
  harness.setConfirmationResponder(() => new Promise(resolve => { release = resolve }))
  harness.render({ isNewUser: false })
  await harness.settle()
  const pending = nodes(harness.tree, node => node.type === 'button' && content(node) === 'Check my email confirmation')[0].props.onClick()
  harness.render()
  assert.equal(nodes(harness.tree, node => node.type === 'button' && content(node) === 'Checking...')[0].props.disabled, true)
  harness.setAuth({ user: { sub: 'person-a', 'outseta:subscriptionUid': 'cycle-b' } })
  harness.render()
  await harness.settle()
  release({ status: 200, json: async () => ({ recorded: true, routing: { status: 'delivered', recoveryRequired: false, automaticRetry: false } }) })
  await pending
  harness.render()
  assert.doesNotMatch(content(harness.tree), /check was received/)
  assert.equal(harness.sideEffects.requests.length, 1)
})

test('quick actions describe available work and honest member-tool access without false map or volume promises', () => {
  const cardParts = Object.fromEntries(['Card', 'CardHeader', 'CardTitle', 'CardContent'].map(name => [name, props => element('div', props)]))
  const { QuickActions } = load('../components/dashboard/QuickActions.tsx', { '@/components/ui/card': cardParts })
  const tree = expand(QuickActions())
  const links = nodes(tree, node => node.type === 'a')
  assert.deepEqual(links.map(node => node.props.href), ['/hiring-firms', '/jobs', '/profile', '/tools'])
  assert.doesNotMatch(content(tree), /View Map|Explore firms near you|50\+|new leads/)
  assert.match(content(tree), /private profile/)
  assert.match(content(links.find(node => node.props.href === '/tools')), /Member Tools.*calculators.*access/)
})
