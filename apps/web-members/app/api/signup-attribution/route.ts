import { createHash } from 'crypto'
import { getCurrentUser } from '@/lib/auth-server'
import { recordConversionEvent } from '@/lib/conversion-events'
import { rateLimit, isRateLimitExceededError } from '@/lib/rate-limit'
import { createServiceRoleClient } from '@/lib/supabase-server'
import { isVerificationTraffic } from '@/lib/verification-traffic'
import { safeFirstReferrer } from '../../../../../packages/acquisition-attribution'

export const dynamic = 'force-dynamic'
const limiter = rateLimit({ limit: 10, intervalMs: 60_000 })
const hour = 60 * 60 * 1000
const reply = (status: number) => new Response(null, {
  status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
})

// Attach an anonymous start to an independently recorded Outseta signup.
// Never modify the registration receipt, grant access, or emit a marketing event.
export async function POST(request: Request) {
  if (process.env.VERCEL_ENV === 'preview' && process.env.INTELLIGENCE_OS_ADMIN_ENABLED === 'true') return reply(204)
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403)
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json'
    || Number(request.headers.get('content-length')) > 512) return reply(400)

  try {
    const user = await getCurrentUser()
    if (!user?.sub) return reply(401)
    await limiter.check('signup-link:' + createHash('sha256').update(user.sub).digest('hex'))
    const body = await request.json().catch(() => null)
    if (!body || Object.keys(body).length !== 2
      || typeof body.eventId !== 'string' || !/^event:[a-z0-9-]{10,100}$/i.test(body.eventId)
      || typeof body.anonymousId !== 'string' || !/^anon:[a-z0-9-]{10,100}$/i.test(body.anonymousId)) return reply(400)

    const db = createServiceRoleClient()
    const [start, signup] = await Promise.all([
      db.from('conversion_events')
        .select('id,session_id,created_at,occurred_at,event_data,source,utm_source,utm_medium,utm_campaign')
        .eq('client_event_id', body.eventId).eq('anonymous_id', body.anonymousId)
        .eq('event_name', 'signup_started').is('member_uid', null).is('member_email', null).maybeSingle(),
      db.from('conversion_events').select('occurred_at')
        .eq('client_event_id', 'outseta-signup:' + user.sub).eq('member_uid', user.sub)
        .eq('event_name', 'signup_completed').eq('source', 'outseta').eq('source_page', 'outseta_webhook').maybeSingle(),
    ])
    if (start.error || signup.error) return reply(503)
    if (!start.data || !signup.data) return reply(202) // webhook or browser receipt still in transit
    const row = start.data
    const created = Date.parse(row.created_at)
    const started = Date.parse(row.occurred_at)
    const registered = Date.parse(signup.data.occurred_at)
    const now = Date.now()
    if (!row.id || !row.session_id || ![created, started, registered].every(Number.isFinite)
      || registered > now || now - created > 48 * hour || created > registered
      || started > registered || registered - created > 2 * hour || Math.abs(created - started) > 5 * 60_000
      || isVerificationTraffic({ ...row.event_data, ...row })) return reply(204)

    const other = await db.from('conversion_events').select('id')
      .eq('anonymous_id', body.anonymousId).neq('member_uid', user.sub).limit(1)
    if (other.error) return reply(503)
    if (other.data?.length) return reply(204)

    // Unique per start, including retries and concurrent tabs. Only the
    // verified session supplies the person. The original event owns the UTMs.
    const referrer = safeFirstReferrer(row.event_data?.first_referrer)
    await recordConversionEvent(db, {
      eventName: 'signup_attribution_linked',
      clientEventId: 'signup-link:' + row.id,
      memberUid: user.sub, anonymousId: body.anonymousId, sessionId: row.session_id,
      eventData: { source: 'signup_link', startId: row.id, ...(referrer ? { first_referrer: referrer } : {}) },
    })
    return reply(204)
  } catch (error) {
    return reply(isRateLimitExceededError(error) ? 429 : 503)
  }
}
