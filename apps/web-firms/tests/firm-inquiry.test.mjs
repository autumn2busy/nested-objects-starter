import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const js = ts.transpileModule(read('lib/firm-inquiry.ts'), {
  compilerOptions: { module: ts.ModuleKind.ESNext },
}).outputText
const { getInterest, services, requestText, emailDraft } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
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

test('preparing and reviewing a request stays in the page until the firm acts', () => {
  const code = read('app/partnerships/InquiryBuilder.tsx')
  assert.doesNotMatch(code, /fetch\(|localStorage|sessionStorage|sendBeacon|action=|dangerouslySetInnerHTML|window\.open\(/)
  assert.match(code, /event\.preventDefault\(\)/)
  assert.match(code, /onClick=\{\(\) => window\.location\.assign\(uri\)\}/)
  assert.match(code, /navigator\.clipboard\.writeText\(body\)/)
  assert.match(code, /Nothing has been sent/)
  assert.match(code, /Edit details/)
})

test('contact, services and the former posting flow reach the partner entry point', async () => {
  const rules = await createRequire(import.meta.url)('../next.config.js').redirects()
  for (const path of ['/contact','/services']) assert.equal(rules.find(rule => rule.source === path)?.destination, '/partnerships')
  assert.match(read('app/post-a-job/page.tsx'), /redirect\('\/partnerships'\)/)
  const home = read('app/page.tsx')
  assert.match(home, /href="\/partnerships\?interest=listing"/)
  assert.match(home, /fictional profiles/i)
  assert.doesNotMatch(home, /guaranteed placement|2,400\+|Post Your First Job Free/)
})
