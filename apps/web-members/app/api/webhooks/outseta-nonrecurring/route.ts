import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { verifyOutsetaSignature } from '@/lib/security'
import { reconcileDirectoryPassAccount, reconcileNonrecurringAccount } from '@/lib/nonrecurring-ac-sync'

export const runtime = 'nodejs'
export const maxDuration = 300

/** A dedicated callback keeps payment/customer repair away from lifecycle sends.
 * Outseta account callbacks use the existing signed webhook secret. An operator
 * may reconcile one exact account/invoice with the same HMAC and a fresh mode-bound
 * request; the existing optional server-only bearer remains compatible.
 * No GET execution, cron, scheduler, contact enrollment, or manual send endpoint.
 */
export async function POST(request: NextRequest) {
  // The independent Pass mode never changes ordinary Free webhook routing.
  // A present invalid Pass setting fails closed instead of falling back to legacy mode.
  const passOnly = process.env.AC_PASS_PAYMENT_SYNC_MODE !== undefined
  const mode = passOnly ? process.env.AC_PASS_PAYMENT_SYNC_MODE : process.env.AC_NONRECURRING_SYNC_MODE
  const respond = (data: unknown, status: number) => NextResponse.json(data, { status,
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
  if (!['verify', 'apply'].includes(mode || '')) {
    return respond({ state: 'blocked', code: passOnly ? 'pass_payment_sync_disabled' : 'nonrecurring_sync_disabled' }, 503)
  }
  const raw = await request.text()
  if (Buffer.byteLength(raw) > 65536) return NextResponse.json({ code: 'payload_too_large' }, { status: 413 })
  const expected = process.env.AC_NONRECURRING_RECONCILE_SECRET
  const bearer = request.headers.get('authorization')?.replace(/^Bearer /, '') || ''
  const operator = !!expected && Buffer.byteLength(expected) === Buffer.byteLength(bearer) &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(bearer))
  const signature = request.headers.get('x-hub-signature-256')
  const signed = verifyOutsetaSignature(signature, raw, process.env.OUTSETA_WEBHOOK_SECRET)
  if (!operator && !signed) return NextResponse.json({ code: 'unauthorized' }, { status: 401 })
  let data: Record<string, unknown>
  try { data = JSON.parse(raw) } catch { return NextResponse.json({ code: 'invalid_json' }, { status: 400 }) }
  if (!data || Array.isArray(data) || typeof data !== 'object') return NextResponse.json({ code: 'invalid_scope' }, { status: 400 })
  // Fresh HMAC operator requests reuse the existing webhook secret. The mode and
  // exact account/invoice are signed, so verify cannot be replayed as apply.
  const signedOperation = passOnly && data.operation === 'pass-payment-only-v1'
  if (signedOperation) {
    const now = Date.now()
    if (!signed || Buffer.byteLength(raw) > 2048 ||
        Object.keys(data).sort().join(',') !== 'accountUid,invoiceUid,issuedAt,mode,operation' ||
        data.mode !== mode || typeof data.issuedAt !== 'number' || !Number.isSafeInteger(data.issuedAt) ||
        data.issuedAt > now || now - data.issuedAt > 120_000 || typeof data.invoiceUid !== 'string') {
      return respond({ code: 'invalid_pass_operation' }, 400)
    }
  } else if (passOnly && data.operation !== undefined) {
    return respond({ code: 'invalid_pass_operation' }, 400)
  }
  // Signed account callbacks only. Invoice/person payloads cannot be mistaken for accounts.
  const accountUid = signedOperation || operator ? data.accountUid : Array.isArray(data.PersonAccount) && !data.Email ? data.Uid : null
  const invoiceUid = signedOperation || operator ? data.invoiceUid : undefined
  if (typeof accountUid !== 'string' || !/^[A-Za-z0-9]{4,40}$/.test(accountUid) ||
      (invoiceUid !== undefined && (typeof invoiceUid !== 'string' || !/^[A-Za-z0-9]{4,40}$/.test(invoiceUid)))) {
    return NextResponse.json({ code: 'invalid_scope' }, { status: 400 })
  }
  const result = await (passOnly ? reconcileDirectoryPassAccount : reconcileNonrecurringAccount)(accountUid, invoiceUid as string | undefined)
  if (result.code === 'exact_existing_member_required') {
    // Callback ordering can precede the membership webhook. Do not acknowledge
    // missing authority as success. The provider must retry after the existing
    // membership callback has saved the exact profile.
    return NextResponse.json(result, { status: 503, headers: { 'Retry-After': '60' } })
  }
  // A provider retry may reconcile uncertain writes by GET; durable intent prevents reposting.
  return respond(result, result.state === 'blocked' || result.state === 'uncertain' ? 409 : 200)
}
