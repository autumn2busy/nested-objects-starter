import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { compileFunction } from 'node:vm'
import { PGlite } from '@electric-sql/pglite'
import { NextRequest } from 'next/server.js'
import * as jose from 'jose'
import ts from 'typescript'

// Exercise the real route, JWT checks, hold/role checks and profile RPCs together.
// Use a local signing key, synthetic directory responses and disposable in-memory SQL.
const { privateKey, publicKey } = await jose.generateKeyPair('RS256')
const jwks = jose.createLocalJWKSet({ keys: [await jose.exportJWK(publicKey)] })
const require = createRequire(import.meta.url)
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
let cookie
const modules = new Map([
  ['server-only', {}],
  ['jose', { ...jose, createRemoteJWKSet: () => jwks }],
  ['next/headers', { cookies: async () => ({ get: name => name === '__Host-no_firm_session' && { value: cookie } }) }],
])
function load(id) {
  if (modules.has(id)) return modules.get(id)
  const path = id.replace(/^@\//, '').replace(/^\.\//, 'lib/firm-profile/')
  if (!path.startsWith('lib/firm-profile/') && !path.startsWith('app/')) return require(id)
  if (modules.has(path)) return modules.get(path)
  const js = ts.transpileModule(read(path + '.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  compileFunction(js, ['exports', 'require'], { filename: path })(exports, load)
  modules.set(path, exports)
  return exports
}

const start = load('app/auth/start/route')
const callback = load('app/auth/callback/route')
const logout = load('app/auth/logout/route')
const { firmLoginReady } = load('lib/firm-profile/configuration')
const api = load('app/api/firm-profile/route')
const { readAuthorizedFirmWorkspaceScope } = load('lib/firm-profile/workspace-scope')
const { OUTSETA_ISSUER } = load('lib/firm-profile/token')
const origin = 'https://firm.example.test'
const serviceRole = 'local.' + Buffer.from('{"role":"service_role"}').toString('base64url') + '.fixture'
const config = {
  FIRM_PROFILE_ENABLED: 'true', FIRMS_APP_ORIGIN: origin,
  OUTSETA_API_KEY: 'fixture', OUTSETA_API_SECRET: 'fixture',
  FIRM_OFFBOARDING_SUPABASE_URL: 'https://holdsfixture.supabase.co',
  FIRM_OFFBOARDING_SUPABASE_SERVICE_ROLE_KEY: serviceRole,
  FIRM_SUPABASE_URL: 'https://profilefixture.supabase.co', FIRM_SUPABASE_SERVICE_ROLE_KEY: serviceRole,
}
const plan = 'wmjGbGQV'
const profile = {
  legalName: 'Sample Company', displayName: 'First company', website: '', address: '',
  primaryContactName: 'Fixture', primaryContactEmail: 'fixture@example.test',
  serviceZips: ['30301'], inspectionTypes: ['Exterior'], requirements: '',
}
async function signIn(account, person, primary, product = plan) {
  cookie = await new jose.SignJWT({
    'outseta:accountUid': account, 'outseta:subscriptionUid': 'sub' + account,
    'outseta:planUid': product, 'outseta:isPrimary': primary ? '1' : '0',
  }).setProtectedHeader({ alg: 'RS256' }).setIssuer(OUTSETA_ISSUER).setAudience(OUTSETA_ISSUER)
    .setJti(crypto.randomUUID()).setSubject(person).setIssuedAt().setExpirationTime('1h').sign(privateKey)
}
function save(editContext, revision, value = profile) {
  const headers = new Headers({ origin, 'Content-Type': 'application/json' })
  if (editContext) headers.set('X-Firm-Edit-Context', editContext)
  return api.PUT(new NextRequest(origin + '/api/firm-profile', {
    method: 'PUT', headers, body: JSON.stringify({ revision, profile: value }),
  }))
}
async function current() {
  const response = await api.GET()
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control'), /no-store/)
  const body = await response.text()
  assert.ok(!body.includes(cookie))
  assert.doesNotMatch(body, /account1|account2|owner001|shared01/)
  return JSON.parse(body)
}

async function finishLogin(expected) {
  const begin = await start.GET()
  assert.equal(begin.status, 303)
  const provider = new URL(begin.headers.get('location'))
  assert.equal(provider.origin, OUTSETA_ISSUER)
  const redirect = new URL(provider.searchParams.get('authenticationCallbackUrl'))
  assert.equal(redirect.origin, origin)
  const state = begin.cookies.get('__Host-no_firm_login').value
  redirect.searchParams.set('access_token', cookie)
  const result = await callback.GET(new NextRequest(redirect, { headers: { cookie: '__Host-no_firm_login=' + state } }))
  assert.equal(result.status, 303)
  assert.equal(result.headers.get('location'), origin + (expected ? '/profile' : '/login?notice=verification'))
  assert.equal(result.cookies.get('__Host-no_firm_login').maxAge, 0)
  const session = result.cookies.get('__Host-no_firm_session')
  assert.equal(session.value, expected ? cookie : '')
  assert.equal(session.httpOnly, true)
  cookie = session.value
}

test('login and redirect stay closed on incomplete private setup even with intake configured', async t => {
  const previous = process.env
  t.after(() => { process.env = previous })
  const network = t.mock.method(globalThis, 'fetch', async () => { throw Error('unexpected request') })
  const keyWith = payload => 'local.' + Buffer.from(JSON.stringify({ role: 'service_role', ...payload })).toString('base64url') + '.fixture'
  const invalid = [
    ...Object.keys(config).map(name => ({ [name]: undefined })),
    { FIRM_PROFILE_ENABLED: 'false' }, { FIRMS_APP_ORIGIN: 'https://firm.example.test/path' },
    { FIRM_SUPABASE_URL: 'https://profilefixture.supabase.co:444' },
    { FIRM_SUPABASE_SERVICE_ROLE_KEY: keyWith({ role: 'anon' }) },
    { FIRM_SUPABASE_SERVICE_ROLE_KEY: keyWith({ ref: 'holdsfixture' }) },
    { FIRM_OFFBOARDING_SUPABASE_SERVICE_ROLE_KEY: keyWith({ exp: 1000 }) },
    { OUTSETA_API_KEY: '  ' }, { OUTSETA_API_SECRET: ' ' },
  ]
  for (const change of invalid) {
    process.env = { ...config, FIRM_INTAKE_TOKEN: 'a'.repeat(64), FIRM_INTAKE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
      FIRM_INTAKE_SUPABASE_URL: 'https://intakefixtureproject.supabase.co', ...change }
    assert.equal(firmLoginReady(), false)
    const response = await start.GET()
    assert.equal(response.status, 503)
    assert.equal(response.headers.has('set-cookie'), false)
    assert.equal(response.headers.has('location'), false)
  }
  assert.equal(network.mock.callCount(), 0)
})

test('signed member, featured, campaign and installment claims stop before any private service', async t => {
  const previous = process.env
  process.env = { ...previous, ...config }
  t.after(() => { process.env = previous })
  const network = t.mock.method(globalThis, 'fetch', async () => { throw Error('unexpected request') })
  for (const product of ['rQVqlLm6', 'B9lYgEW8', 'rQVag1m6', 'vW5aDXW4']) {
    await signIn('account1', 'owner001', true, product)
    await finishLogin(false)
    assert.equal((await api.GET()).status, 401)
  }
  assert.equal(network.mock.callCount(), 0)
})

test('private profile routes enforce the current account, role and membership on every request', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
  await db.exec(read('../../supabase/migrations/20261103170434_firm_customer_profiles.sql'))
  await db.exec('set role service_role')
  const directory = {
    account1: { owner: 'owner001', people: ['owner001', 'shared01'] },
    account2: { plan: 'A93NbYQ0', owner: 'shared01', people: ['shared01'] },
  }
  const holds = new Set()
  let storageCalls = 0
  const previous = process.env
  process.env = { ...previous, ...config }
  t.after(() => { process.env = previous })
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input)
    assert.equal(init.cache, 'no-store')
    assert.equal(init.redirect, 'error')
    if (url.origin === config.FIRM_OFFBOARDING_SUPABASE_URL) {
      const account = url.searchParams.get('account_uid').slice(3)
      return Response.json(holds.has(account) ? [{ account_uid: account }] : [])
    }
    if (url.origin === OUTSETA_ISSUER) {
      const fields = url.searchParams.get('fields').split(',')
      for (const field of ['CurrentSubscription.StartDate', 'CurrentSubscription.EndDate', 'PersonAccount.Person.Uid', 'PrimaryContact.Uid']) assert.ok(fields.includes(field))
      const uid = url.pathname.split('/').at(-1)
      const { owner, people } = directory[uid]
      return Response.json({
        Uid: uid, AccountStage: 3, IsDemo: false, PrimaryContact: { Uid: owner },
        CurrentSubscription: { Uid: 'sub' + uid, StartDate: '2025-01-01T00:00:00', EndDate: null, Account: { Uid: uid }, Plan: { Uid: directory[uid].plan ?? plan } },
        PersonAccount: people.map(Uid => ({ Person: { Uid } })),
      })
    }
    assert.equal(url.origin, config.FIRM_SUPABASE_URL)
    storageCalls++
    const p = JSON.parse(init.body)
    const args = [p.p_account_uid, p.p_person_uid, p.p_is_primary]
    const writing = url.pathname === '/rest/v1/rpc/save_firm_customer_profile'
    if (writing) args.push(p.p_expected_revision, JSON.stringify(p.p_profile))
    else assert.equal(url.pathname, '/rest/v1/rpc/read_firm_customer_profile')
    const query = writing
      ? 'select public.save_firm_customer_profile($1,$2,$3,$4,$5::jsonb) as result'
      : 'select public.read_firm_customer_profile($1,$2,$3) as result'
    try {
      return Response.json((await db.query(query, args)).rows[0].result)
    } catch (error) {
      return Response.json({ code: error.code }, { status: 400 })
    }
  })

  await signIn('account1', 'owner001', true)
  await finishLogin(true)
  const first = await current()
  assert.equal(first.canEdit, true)
  assert.ok(first.editContext)
  assert.equal((await save(first.editContext, 0)).status, 200)
  assert.equal((await current()).profile.displayName, profile.displayName)
  assert.equal((await save(first.editContext, 0)).status, 409)
  const firstId = (await readAuthorizedFirmWorkspaceScope()).profileId
  const signedOut = await logout.POST(new NextRequest(origin + '/auth/logout', { method: 'POST', headers: { origin } }))
  assert.equal(signedOut.status, 303)
  cookie = signedOut.cookies.get('__Host-no_firm_session').value
  assert.equal((await api.GET()).status, 401)
  await signIn('account1', 'owner001', true)
  await finishLogin(true)
  const firstOwner = cookie
  const returned = await current()
  assert.equal(returned.profile.id, firstId)
  assert.equal((await save(first.editContext, 1)).status, 409)

  await signIn('account2', 'shared01', true, 'A93NbYQ0')
  await finishLogin(true)
  const secondOwner = cookie
  const second = await current()
  assert.equal(second.profile, null)
  assert.notEqual(second.editContext, first.editContext)
  const other = { ...profile, displayName: 'Second company', serviceZips: ['10001'] }
  assert.equal((await save(first.editContext, 0)).status, 409)
  assert.equal((await save(second.editContext, 0, other)).status, 200)
  const before = storageCalls
  for (const stale of [undefined, first.editContext]) assert.equal((await save(stale, 1)).status, 409)
  assert.equal(storageCalls, before)
  const scope = await readAuthorizedFirmWorkspaceScope()
  assert.notEqual(scope.profileId, firstId)
  assert.deepEqual(scope.serviceZips, other.serviceZips)

  // A still signed-in monthly customer loses access after switching to the one-time campaign.
  const beforeSwitch = storageCalls
  directory.account2.plan = 'rQVag1m6'
  assert.equal((await api.GET()).status, 403)
  assert.equal((await save(second.editContext, 1, other)).status, 403)
  assert.equal(storageCalls, beforeSwitch)
  directory.account2.plan = 'A93NbYQ0'

  await signIn('account1', 'shared01', false)
  assert.equal((await api.GET()).status, 403)
  await db.exec(`reset role;
    insert into public.firm_customer_memberships(firm_id, outseta_person_uid, member_role)
    select id, 'shared01', 'staff' from public.firm_customer_accounts where outseta_account_uid='account1';
    set role service_role;`)
  await finishLogin(true)
  const staff = await current()
  assert.equal(staff.canEdit, false)
  assert.equal(staff.editContext, null)
  assert.equal(staff.profile.id, firstId)
  const beforeStaffSave = storageCalls
  assert.equal((await save(second.editContext, 1, other)).status, 403)
  assert.equal(storageCalls, beforeStaffSave)
  directory.account1.people = ['owner001']
  assert.equal((await api.GET()).status, 403)
  assert.equal(storageCalls, beforeStaffSave)
  directory.account1.people.push('shared01')
  await db.exec(`reset role;
    update public.firm_customer_memberships set membership_state='revoked' where member_role='staff';
    set role service_role;`)
  assert.equal((await api.GET()).status, 403)
  await assert.rejects(readAuthorizedFirmWorkspaceScope(), { status: 403 })

  await finishLogin(false)
  cookie = firstOwner
  holds.add('account1')
  const beforeHold = storageCalls
  assert.equal((await api.GET()).status, 403)
  assert.equal((await save(returned.editContext, 1)).status, 403)
  assert.equal(storageCalls, beforeHold)
  holds.clear()
  assert.equal((await current()).profile.id, firstId)
  directory.account1.owner = 'shared01'
  assert.equal((await save(returned.editContext, 1)).status, 403)
  directory.account1.owner = 'owner001'
  await db.exec(`reset role;
    update public.firm_customer_memberships set membership_state='revoked' where outseta_person_uid='owner001';
    set role service_role;`)
  assert.equal((await api.GET()).status, 403)
  assert.equal((await save(returned.editContext, 1, other)).status, 403)
  await finishLogin(false)
  cookie = secondOwner
  assert.equal((await current()).profile.displayName, other.displayName)
  await db.exec('reset role')
  assert.equal((await db.query('select count(*)::int as n from public.firm_customer_profile_events')).rows[0].n, 2)
})
