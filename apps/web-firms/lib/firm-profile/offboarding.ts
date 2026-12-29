import 'server-only'
import { holdConnection } from './configuration'

export const FIRM_OFFBOARDING_UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
export type FirmOffboardingAccess = 'allowed' | 'blocked' | 'unavailable'
export type FirmOffboardingSubject = { accountUid?: string; personUid: string }

const TIMEOUT_MS = 5000

export function isFirmOffboardingUid(value: unknown): value is string {
  return typeof value === 'string' && FIRM_OFFBOARDING_UID_PATTERN.test(value)
}

export async function readFirmOffboardingAccess(subject: FirmOffboardingSubject): Promise<FirmOffboardingAccess> {
  const configured = holdConnection()
  const hasAccountContext = subject.accountUid !== undefined
  if (
    !configured ||
    !isFirmOffboardingUid(subject.personUid) ||
    (hasAccountContext && !isFirmOffboardingUid(subject.accountUid))
  ) return 'unavailable'

  const url = new URL('/rest/v1/member_offboarding_holds', configured.origin)
  url.searchParams.set('select', 'account_uid')
  url.searchParams.set('released_at', 'is.null')
  if (hasAccountContext) url.searchParams.set('account_uid', `eq.${subject.accountUid}`)
  else url.searchParams.set('person_uid', `eq.${subject.personUid}`)
  url.searchParams.set('limit', '1')

  let response: Response
  try {
    response = await fetch(url, {
      method: 'GET',
      redirect: 'error',
      headers: {
        Accept: 'application/json',
        apikey: configured.key,
        Authorization: `Bearer ${configured.key}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return 'unavailable'
  }

  if (!response.ok) return 'unavailable'
  try {
    const rows: unknown = await response.json()
    if (!Array.isArray(rows)) return 'unavailable'
    return rows.length === 0 ? 'allowed' : 'blocked'
  } catch {
    return 'unavailable'
  }
}
