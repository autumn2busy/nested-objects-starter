import { ExternalLink } from 'lucide-react'
import {
  formatFirmEvidenceDate,
  normalizeFirmEvidence,
  normalizeFirmEvidenceUrl,
  type FirmEvidenceRecord,
  type FirmEvidenceSection,
  type FirmHudContractRecord,
  type FirmLegalCaseRecord,
  type FirmResearchStatus,
} from '@/lib/firm-evidence'

export type FirmEvidenceProps = {
  evidence?: unknown
  companyWebsite?: unknown
  companyName?: string
}

type Category = 'services' | 'legal_cases' | 'hud_contracts' | 'reputation'
const TITLES: Record<Category, string> = {
  services: 'Official service offerings', legal_cases: 'Legal cases', hud_contracts: 'HUD contracts', reputation: 'Public review sources',
}
const STATUS_LABELS: Record<FirmResearchStatus, string> = {
  not_reviewed: 'Not yet reviewed', verified_records: 'Source records reviewed', no_verified_records: 'No verified records found',
  access_limited: 'Research limited', identity_unresolved: 'Company identity unresolved',
}
const NOT_REVIEWED: Record<Category, string> = {
  services: 'A dedicated official service page has not been verified for this listing.',
  legal_cases: 'Court-record research has not been completed for this listing.',
  hud_contracts: 'HUD contract research has not been completed for this listing.',
  reputation: 'Public review sources have not been reviewed for this listing.',
}
const NO_RECORDS: Record<Category, string> = {
  services: 'No dedicated official service source was verified within the documented research scope.',
  legal_cases: 'No matching case records were verified in the sources checked. This does not establish that no legal cases exist.',
  hud_contracts: 'No matching HUD award records were verified in the sources checked. This does not establish that the company has never performed HUD-related work.',
  reputation: 'No matching review sources were verified within the documented research scope.',
}
const CASE_STATUS = { open: 'Open', closed: 'Closed', remanded: 'Remanded', unknown: 'Status not verified' }
const CONTRACT_STATUS = { in_progress: 'In progress', closed: 'Closed', unknown: 'Status not verified' }
const RELATIONSHIP = { prime: 'Prime award', subaward: 'Subaward', company_reported: 'Company-reported relationship' }

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line break-words text-sm text-slate-800 [overflow-wrap:anywhere]">{value}</dd>
    </div>
  )
}

function EvidenceLink({ url, title }: { url: string; title: string }) {
  return (
    <a href={url} target="_blank" rel="nofollow noopener noreferrer" className="inline-flex max-w-full items-start gap-2 rounded-sm font-semibold text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
      <span className="min-w-0 break-words [overflow-wrap:anywhere]">{title}<span className="sr-only"> (opens in a new tab)</span></span>
      <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  )
}

function RecordCard({ record, category }: { record: FirmEvidenceRecord; category: Category }) {
  const sourceLabel = record.source_kind === 'docket_mirror' ? 'Docket mirror' : record.source_kind === 'public_reviews' ? 'Public review platform' : 'Official source'
  const legal = category === 'legal_cases' ? record as FirmLegalCaseRecord : null
  const contract = category === 'hud_contracts' ? record as FirmHudContractRecord : null
  return (
    <li className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <EvidenceLink url={record.url} title={record.title} />
      <p className="mt-2 break-words text-xs text-slate-500 [overflow-wrap:anywhere]">{record.url}</p>
      <p className="mt-2 text-xs leading-5 text-slate-600">
        {record.publisher} · {sourceLabel} · Checked <time dateTime={record.checked_at}>{formatFirmEvidenceDate(record.checked_at)}</time>
        {record.source_date && <> · Source dated <time dateTime={record.source_date}>{formatFirmEvidenceDate(record.source_date)}</time></>}
      </p>
      {record.summary && <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">{record.summary}</p>}
      {(legal || contract) && (
        <dl className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
          <Detail label="Entity named in source" value={record.entity_name} />
          {legal && <>
            <Detail label="Case number" value={legal.case_number} />
            <Detail label="Court or forum" value={legal.forum} />
            <Detail label="Company's role" value={legal.company_role} />
            <Detail label="Case status" value={`${CASE_STATUS[legal.status]}${legal.status_as_of ? ` as of ${formatFirmEvidenceDate(legal.status_as_of)}` : ''}`} />
            <Detail label="Recorded disposition" value={legal.disposition} />
          </>}
          {contract && <>
            <Detail label="Relationship" value={RELATIONSHIP[contract.relationship]} />
            <Detail label="Agency" value={contract.agency} />
            <Detail label="Award identifier" value={contract.award_id} />
            <Detail label="Parent award identifier" value={contract.parent_award_id} />
            <Detail label="Award status" value={`${CONTRACT_STATUS[contract.status]}${contract.status_as_of ? ` as of ${formatFirmEvidenceDate(contract.status_as_of)}` : ''}`} />
            <Detail label="Performance start" value={contract.period_start ? formatFirmEvidenceDate(contract.period_start) : null} />
            <Detail label="Performance end" value={contract.period_end ? formatFirmEvidenceDate(contract.period_end) : null} />
          </>}
        </dl>
      )}
      {contract?.relationship === 'company_reported' && <p className="mt-3 text-xs leading-5 text-slate-600">This relationship is reported by the company. Independent government award confirmation is pending.</p>}
    </li>
  )
}

function EvidenceSection({ category, section, fallbackUrl }: { category: Category; section: FirmEvidenceSection; fallbackUrl?: string | null }) {
  const message = section.status === 'not_reviewed' ? NOT_REVIEWED[category]
    : section.status === 'no_verified_records' ? NO_RECORDS[category]
      : section.status === 'access_limited' ? 'Some sources could not be checked. The research remains incomplete.'
        : section.status === 'identity_unresolved' ? 'Source records could not be reliably matched to this company. Links are withheld until that match is confirmed.' : null
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5" aria-label={TITLES[category]}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-950">{TITLES[category]}</h3>
        <span className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600">{STATUS_LABELS[section.status]}</span>
      </div>
      {message && <p className="mt-3 text-sm leading-6 text-slate-700">{message}</p>}
      {section.scope_note && <p className="mt-3 whitespace-pre-line break-words text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]"><span className="font-medium">Research scope: </span>{section.scope_note}</p>}
      {section.checked_at && <p className="mt-2 text-xs text-slate-500">Research checked <time dateTime={section.checked_at}>{formatFirmEvidenceDate(section.checked_at)}</time></p>}
      {section.records.length > 0 && <ul className="mt-4 space-y-3">{section.records.map((record, index) => <RecordCard key={`${record.url}-${index}`} record={record} category={category} />)}</ul>}
      {fallbackUrl && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4">
          <EvidenceLink url={fallbackUrl} title="Listed company website" />
          <p className="mt-2 text-xs leading-5 text-slate-600">This is the website stored in the directory. A dedicated service-page source has not been verified.</p>
        </div>
      )}
      {(category === 'legal_cases' || category === 'hud_contracts') && (
        <div className="mt-4 border-t border-slate-200 pt-4 text-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">General research tool</p>
          <EvidenceLink url={category === 'legal_cases' ? 'https://pacer.uscourts.gov/' : 'https://www.usaspending.gov/'} title={category === 'legal_cases' ? 'Federal court records on PACER' : 'Federal awards on USAspending.gov'} />
          <p className="mt-2 text-xs leading-5 text-slate-600">This opens an official research service. It is not a record or finding about this company.</p>
        </div>
      )}
    </section>
  )
}

export function FirmEvidence({ evidence, companyWebsite, companyName }: FirmEvidenceProps) {
  const data = normalizeFirmEvidence(evidence)
  const identityUnresolved = [data.services, data.legal_cases, data.hud_contracts, data.reputation].some(section => section?.status === 'identity_unresolved')
  const fallbackUrl = !identityUnresolved && data.services.records.length === 0 ? normalizeFirmEvidenceUrl(companyWebsite) : null
  return (
    <section className="min-w-0 rounded-xl border border-border-subtle bg-white p-5 shadow-sm sm:p-6" aria-label={companyName ? `Sources and public records for ${companyName}` : 'Company sources and public records'}>
      <h2 className="text-xl font-bold text-text-primary">Sources and public records</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Review official services, dated court records and HUD contract sources. Research status describes what has been checked, not a guarantee that every record has been found.</p>
      <div className="mt-5 space-y-5">
        <EvidenceSection category="services" section={data.services} fallbackUrl={fallbackUrl} />
        <EvidenceSection category="legal_cases" section={data.legal_cases} />
        <EvidenceSection category="hud_contracts" section={data.hud_contracts} />
        {data.reputation && <EvidenceSection category="reputation" section={data.reputation} />}
      </div>
    </section>
  )
}
