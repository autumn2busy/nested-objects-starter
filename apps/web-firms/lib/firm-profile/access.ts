import { FIRM_PLAN_IDS, FirmProfileError, type VerifiedFirmIdentity } from './contracts'

type Claims = {
  sub?: unknown
  'outseta:accountUid'?: unknown
  'outseta:subscriptionUid'?: unknown
  'outseta:planUid'?: unknown
  'outseta:isPrimary'?: unknown
}
type Account = {
  Uid?: string
  IsDemo?: boolean
  AccountStage?: number
  PrimaryContact?: { Uid?: string }
  CurrentSubscription?: {
    Uid?: string
    StartDate?: string
    EndDate?: string | null
    Plan?: { Uid?: string }
    Account?: { Uid?: string }
  }
  PersonAccount?: Array<{ Person?: { Uid?: string } }>
}
const uid = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9]{4,40}$/.test(value)

// Reject unrelated products before querying the hold and account services.
// A claim alone never authorizes access. Check the live subscription below.
export function requireFirmPlan(plan: unknown) {
  if (!FIRM_PLAN_IDS.some(id => id === plan)) throw new FirmProfileError(403, 'An active firm plan is required.')
}

function providerTime(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(value)) return NaN
  // Reject dates which Date.parse silently normalizes into the following month.
  const day = value.slice(0, 10)
  const midnight = Date.parse(day)
  if (!Number.isFinite(midnight) || !new Date(midnight).toISOString().startsWith(day)) return NaN
  // Outseta also returns timestamps with no explicit UTC suffix.
  return Date.parse(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z')
}

// Only invoke with verified JWT claims and a freshly fetched authoritative account.
export function authorizeFirm(claims: Claims, account: Account, now = Date.now()): VerifiedFirmIdentity {
  const accountUid = claims['outseta:accountUid'], personUid = claims.sub
  const subscriptionUid = claims['outseta:subscriptionUid'], planUid = claims['outseta:planUid']
  if (!uid(accountUid) || !uid(personUid) || !uid(subscriptionUid) || !uid(planUid)) {
    throw new FirmProfileError(403, 'Firm membership could not be verified.')
  }
  requireFirmPlan(planUid)
  const subscription = account?.CurrentSubscription
  const start = providerTime(subscription?.StartDate)
  const end = subscription?.EndDate === null ? Infinity : providerTime(subscription?.EndDate)
  if (
    account?.Uid !== accountUid || account.IsDemo !== false || account.AccountStage !== 3 ||
    !subscription || subscription.Uid !== subscriptionUid || subscription.Plan?.Uid !== planUid ||
    subscription.Account?.Uid !== accountUid || !(start <= now && now < end) ||
    !Array.isArray(account.PersonAccount) || !account.PersonAccount.some(relation => relation?.Person?.Uid === personUid)
  ) throw new FirmProfileError(403, 'An active verified firm account is required.')

  const primary = claims['outseta:isPrimary']
  if (primary !== '0' && primary !== '1') throw new FirmProfileError(403, 'Firm role could not be verified.')
  if (!uid(account.PrimaryContact?.Uid) || (primary === '1') !== (account.PrimaryContact.Uid === personUid)) {
    throw new FirmProfileError(403, 'Current firm role could not be verified.')
  }
  return { accountUid, personUid, subscriptionUid, planUid, isPrimary: primary === '1' }
}
