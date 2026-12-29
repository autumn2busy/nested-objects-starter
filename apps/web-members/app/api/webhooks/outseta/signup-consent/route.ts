import { NextResponse } from 'next/server'
import { verifyOutsetaSignature } from '@/lib/security'
import { PLAN_UIDS } from '@/lib/plan-config'
import { createServiceRoleClient } from '@/lib/supabase-server'
import { evaluateSignupConsent, persistSignupConsent } from '@/lib/signup-email-consent'
import { emitFreeJourneySourceEvent } from '@/lib/free-journey-operation-producer'

export const dynamic = 'force-dynamic'
const MAX_BODY_BYTES = 64 * 1024

// Emit only fixed outcome labels. Never log headers, identities, payloads or raw errors.
const outcomeLabels = new Set([
  'signature_configuration_unavailable', 'invalid_signature', 'payload_too_large', 'invalid_json',
  'registration_bundle_required', 'not_requested', 'affirmative_boolean_required', 'plan_unavailable',
  'outside_free_onboarding_scope', 'identity_unavailable', 'non_demo_registration_unavailable',
  'registration_identity_binding_conflict', 'immutable_creation_chronology_unavailable',
  'not_a_fresh_registration', 'persistence_unverified', 'producer_disabled',
  'producer_review_scope_withheld', 'routing_unverified', 'account_request_only',
])

function logOutcome(recorded: boolean, code: string) {
  const label = outcomeLabels.has(code) ? code : 'other'
  console.info('signup-consent', recorded ? 'recorded' : 'not_recorded', label)
}

// Describe only a small, fixed set of schema states on a signed rejection.
// Never serialize keys, values, identifiers, checkbox choices or the body.
function logMissingBundleShape(payload: unknown) {
  const isObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value)
  const body = isObject(payload) ? payload : {}
  const field = (key: string) => !Object.prototype.hasOwnProperty.call(body, key)
    ? 'missing' : isObject(body[key]) ? 'object' : 'invalid'
  const shape = !isObject(payload) ? 'not_object'
    : isObject(body.Data) || isObject(body.data) ? 'wrapped'
      : Array.isArray(body.PersonAccount) ? 'relationships'
        : isObject(body.person) || isObject(body.account) || isObject(body.subscription) ? 'lowercase'
          : 'other'
  console.info('signup-consent-shape', shape, 'person', field('Person'), 'account', field('Account'),
    'subscription', field('Subscription'))
}

function unrecorded(reason: string, status: number) {
  logOutcome(false, reason)
  return NextResponse.json({ recorded: false, reason }, { status })
}

// Configure only the native Sign Up Callback here after signing and payload
// acceptance. General Outseta notifications keep their existing endpoint.
export async function POST(request: Request) {
  const secret = process.env.OUTSETA_WEBHOOK_SECRET
  if (!secret) return unrecorded('signature_configuration_unavailable', 503)
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) {
    return unrecorded('payload_too_large', 413)
  }
  const body = await request.text()
  if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
    return unrecorded('payload_too_large', 413)
  }
  if (!verifyOutsetaSignature(request.headers.get('x-hub-signature-256'), body, secret)) {
    return unrecorded('invalid_signature', 401)
  }
  let payload: unknown
  try { payload = JSON.parse(body) } catch {
    return unrecorded('invalid_json', 400)
  }
  const decision = evaluateSignupConsent(payload, PLAN_UIDS.FREE)
  if (decision.status !== 'accepted') {
    if (decision.reason === 'registration_bundle_required') logMissingBundleShape(payload)
    return unrecorded(decision.reason, decision.status === 'ignored' ? 200 : 422)
  }
  // Preview can validate the new signed format but must never persist it to a shared database.
  if (process.env.VERCEL_ENV === 'preview'
    && (decision.shape === 'account' || process.env.INTELLIGENCE_OS_ADMIN_ENABLED === 'true')) {
    return new Response(null, { status: 204 })
  }
  try {
    await persistSignupConsent(createServiceRoleClient(), decision.receipt)
  } catch {
    // Never log the raw callback or member details. Require exact ledger readback.
    return unrecorded('persistence_unverified', 503)
  }
  // This release records the previously rejected native format only. A
  // saved choice does not authorize subscription, email or journey execution.
  if (decision.shape === 'account') {
    logOutcome(true, 'account_request_only')
    return NextResponse.json({ recorded: true, activeCampaignTracked: false, confirmationRequired: true,
      routing: { status: 'withheld', code: 'account_request_only', recoveryRequired: false, automaticRetry: false } })
  }
  try {
    const routing = await emitFreeJourneySourceEvent({
      kind: 'consent_recorded', occurredAt: decision.receipt.occurredAt,
      outsetaPersonUid: decision.receipt.memberUid,
      subscriptionUid: decision.receipt.eventData.lifecycleCycleId,
    })
    logOutcome(true, routing.code)
    return NextResponse.json({ recorded: true, activeCampaignTracked: false, routing: {
      status: routing.status, code: routing.code, recoveryRequired: routing.recoveryRequired, automaticRetry: false,
    } })
  } catch {
    // Routing uncertainty never erases a successfully verified request receipt.
    logOutcome(true, 'routing_unverified')
    return NextResponse.json({ recorded: true, activeCampaignTracked: false, routing: {
      status: 'failed', code: 'routing_unverified', recoveryRequired: true, automaticRetry: false,
    } })
  }
}
