import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as jsxRuntime from 'react/jsx-runtime'

function load(path, imports = {}) {
  const result = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }, reportDiagnostics: true,
  })
  assert.equal((result.diagnostics || []).filter(item => item.category === ts.DiagnosticCategory.Error).length, 0)
  const exports = {}
  vm.runInNewContext(result.outputText, { exports, URL, Intl, require(name) {
    if (name === 'react/jsx-runtime') return jsxRuntime
    if (name in imports) return imports[name]
    throw new Error('Unexpected import: ' + name)
  } })
  return exports
}
const links = load('../lib/firm-web-link.ts')
const evidence = load('../lib/firm-evidence.ts', { './firm-web-link': links })
const icons = new Proxy({}, { get: () => () => null })
const imports = { 'lucide-react': icons, '@/lib/firm-evidence': evidence }
const { FirmEvidence } = load('../components/directory/FirmEvidence.tsx', imports)
const { FirmRecommendation } = load('../components/directory/FirmRecommendation.tsx', imports)
const plain = value => JSON.parse(JSON.stringify(value))
const record = (extra = {}) => ({ title: 'Synthetic official service page', url: 'https://example.test/services', publisher: 'Synthetic Firm', source_kind: 'official', checked_at: '2026-12-14', ...extra })
const section = (records, extra = {}) => ({ status: 'verified_records', checked_at: '2026-12-14', scope_note: 'Official sources reviewed for the exact company.', records, ...extra })
const document = (extra = {}) => ({ schema_version: 1, ...extra })
const legal = (extra = {}) => record({ title: 'Synthetic Firm v. Example', url: 'https://court.example.test/case/1', entity_name: 'Synthetic Firm LLC', case_number: '1:26-cv-00001', forum: 'Example District Court', status: 'closed', status_as_of: '2026-12-10', disposition: 'Dismissed by a dated order.', ...extra })
const contract = (extra = {}) => record({ title: 'Synthetic HUD award', url: 'https://www.usaspending.gov/award/example', entity_name: 'Synthetic Firm LLC', award_id: 'EXAMPLE-001', agency: 'HUD', relationship: 'prime', status: 'in_progress', status_as_of: '2026-12-13', ...extra })
const render = props => renderToStaticMarkup(React.createElement(FirmEvidence, props))

test('missing, legacy and unsupported documents show unreviewed sections, never a clean record', () => {
  for (const input of [undefined, null, [], {}, 'legacy notes', { schema_version: 2, services: section([record()]) }]) {
    const result = evidence.normalizeFirmEvidence(input)
    for (const key of ['services', 'legal_cases', 'hud_contracts']) {
      assert.equal(result[key].status, 'not_reviewed')
      assert.equal(result[key].records.length, 0)
    }
  }
  const html = render({ evidence: {}, companyWebsite: 'https://example.test', companyName: 'Synthetic Firm' })
  for (const heading of ['Official service offerings', 'Legal cases', 'HUD contracts', 'Not yet reviewed', 'Listed company website']) assert.ok(html.includes(heading), heading)
  assert.doesNotMatch(html, /No lawsuits|No HUD contracts|No verified records found/)
  assert.ok(html.includes('href="https://pacer.uscourts.gov/"'))
  assert.ok(html.includes('href="https://www.usaspending.gov/"'))
  assert.ok(html.includes('not a record or finding about this company'))
})

test('public projection strips unknown and private properties at every level without mutating input', () => {
  const input = document({ private_notes: 'PRIVATE TOP', services: section([record({ private_notes: 'PRIVATE RECORD', auth_token: 'PRIVATE TOKEN' })], { internal_notes: 'PRIVATE GROUP' }) })
  const original = JSON.stringify(input)
  const result = evidence.normalizeFirmEvidence(input)
  assert.equal(result.services.status, 'verified_records')
  assert.equal(result.services.records.length, 1)
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|internal_notes|auth_token|private_notes/)
  assert.equal(JSON.stringify(input), original)
  assert.deepEqual(Object.keys(plain(result.services.records[0])).sort(), ['checked_at', 'entity_name', 'publisher', 'source_date', 'source_kind', 'summary', 'title', 'url'].sort())
})

test('unsafe, credential-bearing and oversized URLs cannot become evidence or fallback links', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,bad', 'mailto:person@example.test', 'https://user:password@example.test', 'https://localhost/', 'https://example.internal/', 'http://127.0.0.1/', 'https://10.0.0.1/', 'https://[::ffff:192.168.1.1]/', 'https://example.test/?access_token=secret', 'https://example.test/?api-key=secret', `https://example.test/${'x'.repeat(2050)}`]) {
    assert.equal(evidence.normalizeFirmEvidenceUrl(url), null, url)
    const result = evidence.normalizeFirmEvidence(document({ services: section([record({ url })]) }))
    assert.equal(result.services.status, 'not_reviewed')
    assert.equal(result.services.records.length, 0)
    assert.ok(!render({ companyWebsite: url }).includes('Listed company website'))
  }
  assert.equal(evidence.normalizeFirmEvidenceUrl('www.example.test/services?type=inspections#details'), 'https://www.example.test/services?type=inspections#details')
})

test('category source types and essential record identity are enforced', () => {
  const result = evidence.normalizeFirmEvidence(document({
    services: section([record({ source_kind: 'public_reviews' }), record({ title: 'x'.repeat(201) }), record({ publisher: '' })]),
    legal_cases: section([legal({ source_kind: 'public_reviews' }), legal({ case_number: null }), legal({ entity_name: null }), legal({ source_kind: 'docket_mirror' })]),
    hud_contracts: section([contract({ source_kind: 'docket_mirror' }), contract({ award_id: null }), contract({ relationship: 'supplier' }), contract({ relationship: ['prime'] }), contract()]),
  }))
  assert.equal(result.services.status, 'not_reviewed')
  assert.equal(result.legal_cases.records.length, 1)
  assert.equal(result.legal_cases.records[0].source_kind, 'docket_mirror')
  assert.equal(result.hud_contracts.records.length, 1)
})

test('a known case status requires valid dated evidence no later than the source check', () => {
  for (const extra of [{ status_as_of: null }, { status_as_of: '2026-02-30' }, { status_as_of: '2026-12-15' }, { status: 'won' }, { status: 'Closed' }]) {
    const result = evidence.normalizeFirmEvidence(document({ legal_cases: section([legal(extra)]) })).legal_cases.records[0]
    assert.equal(result.status, 'unknown')
    assert.equal(result.status_as_of, null)
    assert.equal(result.disposition, null)
  }
  const result = evidence.normalizeFirmEvidence(document({ legal_cases: section([legal({ status: 'remanded' })]) })).legal_cases.records[0]
  assert.equal(result.status, 'remanded')
  assert.equal(result.status_as_of, '2026-12-10')
  assert.equal(evidence.normalizeFirmEvidence(document({ legal_cases: section([legal({ checked_at: '2026-02-30' })]) })).legal_cases.records.length, 0)
})

test('bounded negative findings require a dated scope and no contradictory records', () => {
  const confirmed = { status: 'no_verified_records', checked_at: '2026-12-14', scope_note: 'Reviewed the named federal sources for this exact entity.', records: [] }
  const result = evidence.normalizeFirmEvidence(document({ legal_cases: confirmed, hud_contracts: confirmed }))
  assert.equal(result.legal_cases.status, 'no_verified_records')
  const html = render({ evidence: document({ legal_cases: confirmed, hud_contracts: confirmed }) })
  assert.ok(html.includes('does not establish that no legal cases exist'))
  assert.ok(html.includes('does not establish that the company has never performed HUD-related work'))
  for (const extra of [{ checked_at: null }, { scope_note: null }, { records: [legal()] }, { records: 'not an array' }]) {
    assert.equal(evidence.normalizeFirmEvidence(document({ legal_cases: { ...confirmed, ...extra } })).legal_cases.status, 'not_reviewed')
  }
})

test('unreviewed, access-limited and identity-unresolved groups cannot publish supplied records', () => {
  for (const status of ['not_reviewed', 'access_limited', 'identity_unresolved', 'anything_else']) {
    const result = evidence.normalizeFirmEvidence(document({ services: section([record()], { status }) }))
    assert.equal(result.services.records.length, 0)
    assert.notEqual(result.services.status, 'verified_records')
  }
  const html = render({ companyWebsite: 'https://mismatched.example.test', evidence: document({ legal_cases: { status: 'identity_unresolved', records: [] } }) })
  assert.ok(html.includes('Company identity unresolved'))
  assert.doesNotMatch(html, /mismatched.example.test|Listed company website/)
})

test('record counts, duplicates, optional lengths and public data boundaries are bounded', () => {
  const records = Array.from({ length: 80 }, (_, i) => record({ url: `https://example.test/services/${i}`, summary: 'x'.repeat(1201) }))
  const result = evidence.normalizeFirmEvidence(document({ services: section([record(), record(), ...records]) }))
  assert.equal(result.services.records.length, evidence.MAX_FIRM_EVIDENCE_RECORDS)
  assert.equal(new Set(result.services.records.map(item => item.url)).size, result.services.records.length)
  assert.equal(result.services.records[1].summary, null)
  const inherited = Object.create({ schema_version: 1, services: section([record()]) })
  assert.equal(evidence.normalizeFirmEvidence(inherited).services.status, 'not_reviewed')
})

test('HUD award metadata preserves prime/subaward distinctions and labels company claims', () => {
  const data = document({ hud_contracts: section([
    contract({ relationship: 'subaward', parent_award_id: 'PARENT-001', period_start: '2026-01-01', period_end: '2025-12-31' }),
    contract({ url: 'https://example.test/government-work', award_id: null, relationship: 'company_reported', status_as_of: null }),
  ]) })
  const result = evidence.normalizeFirmEvidence(data)
  assert.equal(result.hud_contracts.records[0].relationship, 'subaward')
  assert.equal(result.hud_contracts.records[0].period_start, null)
  assert.equal(result.hud_contracts.records[0].period_end, null)
  assert.equal(result.hud_contracts.records[1].status, 'unknown')
  const html = render({ evidence: data })
  assert.ok(html.includes('Parent award identifier'))
  assert.ok(html.includes('Company-reported relationship'))
  assert.ok(html.includes('Independent government award confirmation is pending'))
})

test('real evidence components render dated records with escaped copy and wrapping', () => {
  const html = render({ evidence: document({ services: section([record({ summary: '<script>unsafe()</script>', private_notes: 'SECRET' })]), legal_cases: section([legal({ source_kind: 'docket_mirror' })]) }) })
  assert.ok(html.includes('&lt;script&gt;unsafe()&lt;/script&gt;'))
  assert.doesNotMatch(html, /<script>|SECRET|Listed company website/)
  assert.ok(html.includes('Docket mirror'))
  assert.ok(html.includes('Closed as of Dec 10, 2026'))
  assert.ok(html.includes('overflow-wrap:anywhere'))
  assert.ok(html.includes('rel="nofollow noopener noreferrer"'))
})

test('owner recommendation is explicit and independent of ratings or verification', () => {
  const input = Object.freeze({ status: 'not_recommended', note: 'Owner editorial decision. Listed for reference.', reviewedAt: '2026-12-14T17:42:18.123456+00:00', contractor_rating: 4.8, vendor_verified: true, private_notes: 'SECRET' })
  const result = evidence.normalizeFirmRecommendation(input)
  assert.equal(result.status, 'not_recommended')
  assert.equal(result.reviewedAt, '2026-12-14T17:42:18.123Z', 'Supabase timestamptz values retain a valid ISO date')
  assert.doesNotMatch(JSON.stringify(result), /contractor_rating|vendor_verified|SECRET/)
  assert.equal(input.contractor_rating, 4.8)
  const full = renderToStaticMarkup(React.createElement(FirmRecommendation, input))
  const compact = renderToStaticMarkup(React.createElement(FirmRecommendation, { ...input, compact: true }))
  for (const html of [full, compact]) {
    assert.ok(html.includes('Not recommended by Nested Objects'))
    assert.doesNotMatch(html, /4\.8|Vendor verified|contractor rating|SECRET/)
  }
  assert.ok(full.includes('Dec 14, 2026'))
  assert.ok(full.includes('dateTime="2026-12-14T17:42:18.123Z"'))
  assert.ok(!compact.includes(input.note))
  for (const status of [undefined, null, 'not_reviewed', 'Recommended', 'unknown', ['recommended']]) {
    const html = renderToStaticMarkup(React.createElement(FirmRecommendation, { status, note: 'Unreviewed claim', reviewedAt: 'not a date' }))
    assert.ok(html.includes('Recommendation not yet reviewed'))
    assert.doesNotMatch(html, /Recommended by Nested Objects|Unreviewed claim|Invalid Date/)
  }
})
