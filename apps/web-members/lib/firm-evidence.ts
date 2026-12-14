import { normalizeFirmWebLink } from './firm-web-link'

export const FIRM_RESEARCH_STATUSES = [
  'not_reviewed', 'verified_records', 'no_verified_records', 'access_limited', 'identity_unresolved',
] as const
export type FirmResearchStatus = typeof FIRM_RESEARCH_STATUSES[number]
export type FirmEvidenceSourceKind = 'official' | 'docket_mirror' | 'public_reviews'
export type FirmRecommendationStatus = 'not_reviewed' | 'recommended' | 'not_recommended'
export type FirmCaseStatus = 'open' | 'closed' | 'remanded' | 'unknown'
export type FirmContractStatus = 'in_progress' | 'closed' | 'unknown'
export type FirmContractRelationship = 'prime' | 'subaward' | 'company_reported'

export type FirmEvidenceRecord = {
  title: string
  url: string
  publisher: string
  source_kind: FirmEvidenceSourceKind
  checked_at: string
  source_date: string | null
  summary: string | null
  entity_name: string | null
}

export type FirmLegalCaseRecord = FirmEvidenceRecord & {
  case_number: string
  forum: string
  company_role: string | null
  status: FirmCaseStatus
  status_as_of: string | null
  disposition: string | null
}

export type FirmHudContractRecord = FirmEvidenceRecord & {
  award_id: string | null
  parent_award_id: string | null
  agency: string
  relationship: FirmContractRelationship
  period_start: string | null
  period_end: string | null
  status: FirmContractStatus
  status_as_of: string | null
}

export type FirmEvidenceSection<T extends FirmEvidenceRecord = FirmEvidenceRecord> = {
  status: FirmResearchStatus
  checked_at: string | null
  scope_note: string | null
  records: T[]
}

export type FirmEvidenceData = {
  schema_version: 1
  services: FirmEvidenceSection
  legal_cases: FirmEvidenceSection<FirmLegalCaseRecord>
  hud_contracts: FirmEvidenceSection<FirmHudContractRecord>
  reputation?: FirmEvidenceSection
}

export type FirmRecommendationData = {
  status: FirmRecommendationStatus
  note: string | null
  reviewedAt: string | null
}

export const MAX_FIRM_EVIDENCE_RECORDS = 25
const MAX_INPUT_RECORDS = 100
const SOURCE_KINDS: readonly string[] = ['official', 'docket_mirror', 'public_reviews']
type JsonObject = Record<string, unknown>

function object(value: unknown): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject : null
}

function own(value: JsonObject, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined
}

function text(value: unknown, limit: number): string | null {
  if (typeof value !== 'string' || value.length > limit) return null
  const cleaned = value.trim()
  return cleaned && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(cleaned) ? cleaned : null
}

/** Only explicit ISO dates are accepted; impossible calendar dates remain unknown. */
function date(value: unknown): string | null {
  const input = text(value, 40)
  if (!input || !/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d))?$/.test(input)) return null
  const day = input.slice(0, 10)
  const calendar = new Date(`${day}T00:00:00.000Z`)
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== day) return null
  const parsed = new Date(input)
  return Number.isFinite(parsed.getTime()) ? input.length === 10 ? day : parsed.toISOString() : null
}

export function formatFirmEvidenceDate(value: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
}

/** Evidence links must be public pages, not credential-bearing or session-specific URLs. */
export function normalizeFirmEvidenceUrl(value: unknown): string | null {
  const input = text(value, 2048)
  const normalized = normalizeFirmWebLink(input)
  if (!normalized) return null
  const url = new URL(normalized)
  if (url.hostname.startsWith('[') || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(url.hostname)) return null
  for (const key of url.searchParams.keys()) {
    if (/^(?:access_token|refresh_token|authorization|password|secret|api[_-]?key|token)$/i.test(key)) return null
  }
  return normalized
}

function baseRecord(value: unknown, sourceKinds: readonly FirmEvidenceSourceKind[]): FirmEvidenceRecord | null {
  const input = object(value)
  if (!input) return null
  const title = text(own(input, 'title'), 200)
  const url = normalizeFirmEvidenceUrl(own(input, 'url'))
  const publisher = text(own(input, 'publisher'), 160)
  const checkedAt = date(own(input, 'checked_at'))
  const kind = own(input, 'source_kind')
  if (!title || !url || !publisher || !checkedAt || typeof kind !== 'string' || !SOURCE_KINDS.includes(kind) || !sourceKinds.includes(kind as FirmEvidenceSourceKind)) return null
  return {
    title, url, publisher, source_kind: kind as FirmEvidenceSourceKind, checked_at: checkedAt,
    source_date: date(own(input, 'source_date')),
    summary: text(own(input, 'summary'), 1200),
    entity_name: text(own(input, 'entity_name'), 240),
  }
}

function observedStatus<T extends string>(input: JsonObject, checkedAt: string, allowed: readonly T[]): { status: T | 'unknown'; status_as_of: string | null } {
  const value = own(input, 'status')
  const observedAt = date(own(input, 'status_as_of'))
  if (typeof value !== 'string' || !allowed.includes(value as T) || !observedAt || observedAt.slice(0, 10) > checkedAt.slice(0, 10)) {
    return { status: 'unknown', status_as_of: null }
  }
  return { status: value as T, status_as_of: observedAt }
}

function legalRecord(value: unknown): FirmLegalCaseRecord | null {
  const input = object(value)
  const base = baseRecord(value, ['official', 'docket_mirror'])
  if (!input || !base || !base.entity_name) return null
  const caseNumber = text(own(input, 'case_number'), 120)
  const forum = text(own(input, 'forum'), 200)
  if (!caseNumber || !forum) return null
  const status = observedStatus(input, base.checked_at, ['open', 'closed', 'remanded'] as const)
  return {
    ...base, case_number: caseNumber, forum,
    company_role: text(own(input, 'company_role'), 120),
    ...status,
    disposition: status.status === 'unknown' ? null : text(own(input, 'disposition'), 1000),
  }
}

function contractRecord(value: unknown): FirmHudContractRecord | null {
  const input = object(value)
  const base = baseRecord(value, ['official'])
  if (!input || !base || !base.entity_name) return null
  const agency = text(own(input, 'agency'), 200)
  const relationship = own(input, 'relationship')
  const awardId = text(own(input, 'award_id'), 120)
  if (!agency || typeof relationship !== 'string' || !['prime', 'subaward', 'company_reported'].includes(relationship)) return null
  if (relationship !== 'company_reported' && !awardId) return null
  let periodStart = date(own(input, 'period_start'))
  let periodEnd = date(own(input, 'period_end'))
  if (periodStart && periodEnd && periodEnd.slice(0, 10) < periodStart.slice(0, 10)) {
    periodStart = null
    periodEnd = null
  }
  return {
    ...base, award_id: awardId,
    parent_award_id: text(own(input, 'parent_award_id'), 120),
    agency, relationship: relationship as FirmContractRelationship,
    period_start: periodStart, period_end: periodEnd,
    ...observedStatus(input, base.checked_at, ['in_progress', 'closed'] as const),
  }
}

function emptySection<T extends FirmEvidenceRecord>(): FirmEvidenceSection<T> {
  return { status: 'not_reviewed', checked_at: null, scope_note: null, records: [] }
}

function section<T extends FirmEvidenceRecord>(value: unknown, normalizeRecord: (value: unknown) => T | null): FirmEvidenceSection<T> {
  const input = object(value)
  if (!input) return emptySection<T>()
  const statusValue = own(input, 'status')
  let status: FirmResearchStatus = typeof statusValue === 'string' && FIRM_RESEARCH_STATUSES.includes(statusValue as FirmResearchStatus)
    ? statusValue as FirmResearchStatus : 'not_reviewed'
  const checkedAt = date(own(input, 'checked_at'))
  const scopeNote = text(own(input, 'scope_note'), 1200)
  const rawRecords = own(input, 'records')
  const records: T[] = []
  const seen = new Set<string>()
  if (status === 'verified_records' && Array.isArray(rawRecords)) {
    for (const raw of rawRecords.slice(0, MAX_INPUT_RECORDS)) {
      const record = normalizeRecord(raw)
      if (!record) continue
      const identity = `${record.url}|${'case_number' in record ? record.case_number : ''}|${'award_id' in record ? record.award_id : ''}`
      if (seen.has(identity)) continue
      seen.add(identity)
      records.push(record)
      if (records.length >= MAX_FIRM_EVIDENCE_RECORDS) break
    }
  }
  if (status === 'verified_records' && records.length === 0) status = 'not_reviewed'
  if (status === 'no_verified_records' && (!checkedAt || !scopeNote || !Array.isArray(rawRecords) || rawRecords.length > 0)) status = 'not_reviewed'
  return { status, checked_at: checkedAt, scope_note: scopeNote, records }
}

/** Explicit projection of public evidence. Never spread database JSON into client props. */
export function normalizeFirmEvidence(value: unknown): FirmEvidenceData {
  const input = object(value)
  if (!input || own(input, 'schema_version') !== 1) {
    return { schema_version: 1, services: emptySection(), legal_cases: emptySection(), hud_contracts: emptySection() }
  }
  const result: FirmEvidenceData = {
    schema_version: 1,
    services: section(own(input, 'services'), record => baseRecord(record, ['official'])),
    legal_cases: section(own(input, 'legal_cases'), legalRecord),
    hud_contracts: section(own(input, 'hud_contracts'), contractRecord),
  }
  if (object(own(input, 'reputation'))) {
    result.reputation = section(own(input, 'reputation'), record => baseRecord(record, ['official', 'public_reviews']))
  }
  return result
}

export function normalizeFirmRecommendation(value: unknown): FirmRecommendationData {
  const input = object(value)
  const status = input ? own(input, 'status') : undefined
  if (!input || typeof status !== 'string' || !['recommended', 'not_recommended'].includes(status)) {
    return { status: 'not_reviewed', note: null, reviewedAt: null }
  }
  return {
    status: status as FirmRecommendationStatus,
    note: text(own(input, 'note'), 800),
    reviewedAt: date(own(input, 'reviewedAt')),
  }
}
