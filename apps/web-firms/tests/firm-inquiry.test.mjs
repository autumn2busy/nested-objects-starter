import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { compileFunction } from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import * as icons from 'lucide-react'

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8')
// Render the actual routes with the app's React, Link and icon dependencies.
// Keep the TypeScript loader local to these tests instead of installing a global hook.
function load(path, imports = {}) {
  // Use the package's ESM entry, as the app does, within this CommonJS test loader.
  const dependencies = { 'lucide-react': icons, ...imports }
  const js = ts.transpileModule(read(path), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  const exports = {}
  const require = createRequire(import.meta.url)
  compileFunction(js, ['exports', 'require'], { filename: path })(exports, id => dependencies[id] ?? require(id))
  return exports
}
const inquiry = load('lib/firm-inquiry.ts')
const catalog = load('lib/firm-offers.ts')
const { getInterest, services, requestText, emailDraft } = inquiry
const { offers } = catalog
const builder = load('app/partnerships/InquiryBuilder.tsx', { '../../lib/firm-inquiry': inquiry })
const Home = load('app/page.tsx', { '../lib/firm-inquiry': inquiry, '../lib/firm-offers': catalog }).default
const Inquiries = load('app/partnerships/page.tsx', {
  '../../lib/firm-inquiry': inquiry, '../../lib/firm-offers': catalog, './InquiryBuilder': builder,
  '../../lib/firm-leads': { intakeConfig: () => null },
}).default
const renderInquiry = async interest => renderToStaticMarkup(await Inquiries({ searchParams: Promise.resolve({ interest }) }))
const details = {
  company: 'Sample & Co.', scope: 'Inspections and preservation',
  area: 'Sample County, PA', route: 'https://example.test/apply?role=crew&region=NE',
}

for (const interest of ['listing', 'coverage', 'partnership']) {
  test(interest + ' keeps a single recipient, correct request type and approval boundary', () => {
    assert.equal(getInterest(interest), interest)
    const draft = requestText(interest, details)
    const link = new URL(emailDraft(interest, draft))
    assert.equal(link.protocol, 'mailto:')
    assert.equal(link.pathname, 'info@nestedobjects.com')
    assert.deepEqual([...link.searchParams.keys()], ['subject', 'body'])
    assert.equal(link.searchParams.get('subject'), services[interest].title)
    assert.equal(link.searchParams.get('body').replaceAll('\r\n', '\n'), draft)
    for (const piece of Object.values(details)) assert.ok(draft.includes(piece))
    assert.ok(draft.includes(interest === 'partnership' ? 'Audience:' : 'Priority territory:'))
    assert.match(draft, /check with me before sharing/)
  })
}

test('empty or ambiguous interests use listing and cannot inject a subject', () => {
  for (const interest of [undefined, null, ['coverage'], '__proto__', 'listing&bcc=other']) {
    assert.equal(getInterest(interest), 'listing')
  }
})

test('blank required fields block a draft and a missing application link does not', () => {
  for (const key of ['area','company','scope']) {
    const draft = requestText('listing', { ...details, [key]: '   ' })
    assert.equal(draft, '')
    assert.equal(emailDraft('listing', draft), null)
  }
  const draft = requestText('listing', { ...details, route: '' })
  assert.ok(draft)
  assert.doesNotMatch(draft, /Application route/)
})

test('malformed, oversized and contact-like input never changes the message destination', () => {
  const body = requestText('coverage', { ...details, scope: 'Photos\r\n&bcc=test%40example.test#now' })
  const uri = new URL(emailDraft('coverage', body))
  assert.equal(uri.searchParams.has('bcc'), false)
  assert.equal(uri.hash, '')
  assert.doesNotMatch(body, /\n&bcc/)
  assert.equal(emailDraft('coverage', '例'.repeat(220)), null)
  assert.equal(emailDraft('coverage', '\uD800'), null)
  assert.ok(emailDraft('coverage', '📝'))
})

test('preparing and reviewing a request stays in the page until the firm acts', async () => {
  const code = read('app/partnerships/InquiryBuilder.tsx')
  assert.doesNotMatch(code, /localStorage|sessionStorage|sendBeacon|action=|dangerouslySetInnerHTML|window\.open\(/)
  assert.equal((code.match(/fetch\(/g) ?? []).length, 1)
  assert.match(code, /credentials: 'same-origin'/)
  assert.match(code, /if \(!direct \|\| !review \|\| !body \|\| received \|\| pending\.current\) return/)
  assert.match(code, /type="button" disabled=\{saving\}[^>]*onClick=\{submitRequest\}/)
  assert.doesNotMatch(await renderInquiry('listing'), /Work email for our reply|Submit request/)
  assert.match(code, /event\.preventDefault\(\)/)
  assert.match(code, /onClick=\{\(\) => window\.location\.assign\(uri\)\}/)
  assert.match(code, /navigator\.clipboard\.writeText\(body\)/)
  assert.match(code, /Nothing has been sent/)
  assert.match(code, /Edit details/)
})

test('contact, services and the former posting flow reach the partner entry point', async () => {
  const rules = await createRequire(import.meta.url)('../next.config.js').redirects()
  for (const path of ['/contact','/services','/post-a-job']) assert.equal(rules.find(rule => rule.source === path)?.destination, '/partnerships')
  assert.match(read('app/post-a-job/page.tsx'), /redirect\('\/partnerships'\)/)
  const home = renderToStaticMarkup(Home())
  assert.match(home, /href="\/partnerships\?interest=listing"/)
  assert.match(home, /fictional profiles/i)
  assert.doesNotMatch(home, /guaranteed placement|2,400\+|Post Your First Job Free/)
})

test('the homepage and every inquiry route present the same three entry points', async () => {
  const home = renderToStaticMarkup(Home())
  const paths = { listing: 'List Your Company', coverage: 'Recruit Field Professionals', partnership: 'Partner With Us' }
  assert.equal((home.match(/<article\b/g) ?? []).length, 3)
  for (const [key, label] of Object.entries(paths)) {
    assert.ok(home.includes('href="/partnerships?interest=' + key + '"'))
    assert.ok(home.includes(label))
    const page = await renderInquiry(key)
    assert.equal((page.match(/aria-current="page"/g) ?? []).length, 1)
    assert.ok(page.includes('href="/partnerships?interest=' + key + '#request"'))
    for (const title of Object.values(paths)) assert.ok(page.includes(title))
    assert.equal((page.match(/type="radio"/g) ?? []).length, offers[key].length)
  }
})

test('listing defaults to free, distinguishes featured visibility and offers no active sourcing', async () => {
  const page = await renderInquiry('listing')
  assert.match(page, /Free/)
  assert.match(page, /\$99\/month/)
  assert.match(page, /labeled Featured in relevant results/)
  assert.match(page, /availability and confirmation before billing/)
  assert.match(page, /Payment never changes your rating/)
  assert.match(page, /Neither listing includes active sourcing/)
  assert.match(page, /<input(?=[^>]*value="basic")(?=[^>]*checked="")[^>]*>/)
  assert.doesNotMatch(page, /\$499|\$2,000/)
})

test('recruiting separates campaign, recurring service and new coverage without preselecting a paid option', async () => {
  const page = await renderInquiry('coverage')
  assert.doesNotMatch(page, /checked=""|\$99/)
  assert.equal((page.match(/type="radio"/g) ?? []).length, 3)
  for (const text of ['$499 one-time', '$499/month', '$2,000 per pilot', 'Your team screens applicants',
    'No renewal or automatic upgrade', 'initial screening', 'monthly report', 'New campaigns are scoped separately',
    'new roster', 'pays contractors directly']) assert.ok(page.includes(text), text)
  assert.match(page, /inquiry only/i)
  assert.match(page, /guarantee responses, hires or coverage/)
})

test('each service keeps its own scope and price in the reviewed text and email subject', () => {
  for (const interest of ['listing', 'coverage']) {
    for (const offer of offers[interest]) {
      const body = requestText(interest, details, offer)
      const link = new URL(emailDraft(interest, body, offer))
      assert.ok(body.includes(offer.title) && body.includes(offer.price) && body.includes(offer.inquiry))
      assert.match(body, /does not authorize work or billing/)
      assert.equal(link.searchParams.get('body').replaceAll('\r\n', '\n'), body)
      assert.equal(link.searchParams.get('subject'), services[interest].title + ' — ' + offer.title + ' (' + offer.price + ')')
      for (const other of offers[interest].filter(item => item.id !== offer.id)) assert.ok(!body.includes(other.title))
    }
  }
})

test('partnerships never inherit listing or recruiting prices, even with a stale paid selection', async () => {
  const page = await renderInquiry('partnership')
  assert.doesNotMatch(page, /\$\d|type="radio"|monthly report|\brenewal\b/i)
  assert.match(page, /terms privately/)
  for (const stale of [...offers.listing, ...offers.coverage]) {
    const body = requestText('partnership', details, stale)
    const link = new URL(emailDraft('partnership', body, stale))
    assert.doesNotMatch(body, /\$\d|Application route|Priority territory/)
    assert.equal(link.searchParams.get('subject'), 'Partner With Us')
    assert.match(body, /terms privately/)
  }
})

test('legacy public links never strand firms on a missing local page', async () => {
  const rules = await createRequire(import.meta.url)('../next.config.js').redirects()
  const expected = {
    '/pricing': '/#possibilities',
    '/about': 'https://members.nestedobjects.com/about-us',
    '/about-us': 'https://members.nestedobjects.com/about-us',
    '/qualifications': 'https://members.nestedobjects.com/about-us',
    '/job-directory-1': 'https://members.nestedobjects.com/hiring-firms',
    '/hiring-firms': 'https://members.nestedobjects.com/hiring-firms',
    '/news': 'https://members.nestedobjects.com/guides',
    '/guides': 'https://members.nestedobjects.com/guides',
  }
  for (const [source, destination] of Object.entries(expected)) {
    assert.deepEqual(rules.filter(rule => rule.source === source).map(rule => rule.destination), [destination])
  }
  assert.match(renderToStaticMarkup(Home()), /id="possibilities"/)
})

test('the sitemap only advertises public firm pages and leaves samples out of search', () => {
  const entries = load('app/sitemap.ts').default()
  assert.deepEqual(entries.map(item => item.url), [
    'https://firms.nestedobjects.com/',
    'https://firms.nestedobjects.com/partnerships',
    'https://firms.nestedobjects.com/dashboard',
  ])
  for (const file of ['app/inspectors/page.tsx','app/inspectors/[id]/page.tsx','app/inspectors/[id]/resume/page.tsx']) {
    assert.match(read(file), /robots:\s*\{\s*index:\s*false/)
  }
})

test('only production allows crawling and advertises the firms sitemap', () => {
  const robots = load('app/robots.ts').default
  const prior = process.env.VERCEL_ENV
  try {
    for (const env of ['development', 'preview']) {
      process.env.VERCEL_ENV = env
      assert.deepEqual(robots(), { rules: [{ userAgent: '*', disallow: '/' }] })
    }
    process.env.VERCEL_ENV = 'production'
    assert.deepEqual(robots(), {
      rules: [{ userAgent: '*', allow: '/' }],
      sitemap: 'https://firms.nestedobjects.com/sitemap.xml',
    })
  } finally {
    if (prior === undefined) delete process.env.VERCEL_ENV
    else process.env.VERCEL_ENV = prior
  }
})
