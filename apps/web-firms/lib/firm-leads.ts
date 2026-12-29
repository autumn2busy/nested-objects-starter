import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { offers } from './firm-offers'

const keys = ['email', 'company', 'interest', 'offer', 'scope', 'area', 'route'] as const
type Lead = Record<typeof keys[number], string>
const maxBytes = 8192
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function parseLead(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const obj = input as Record<string, unknown>
  if (Object.keys(obj).length !== keys.length + 1 || typeof obj.id !== 'string' || !uuid.test(obj.id)) return null
  const lead = {} as Lead
  for (const key of keys) {
    const value = obj[key]
    if (typeof value !== 'string' || /[\u0000-\u001f\u007f\uD800-\uDFFF]/.test(value.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''))) return null
    lead[key] = value.trim().replace(/\s+/g, ' ')
    if (key !== 'route' && !lead[key]) return null
  }
  if (lead.company.length > 100 || lead.area.length > 140 || lead.scope.length > 220 || lead.route.length > 220 ||
      lead.email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(lead.email)) return null
  if (lead.interest === 'partnership') {
    if (lead.offer !== 'partnership') return null
  } else if ((lead.interest !== 'listing' && lead.interest !== 'coverage')
      || !offers[lead.interest].some(item => item.id === lead.offer)) return null
  return { id: obj.id, lead }
}

export function intakeConfig(env: NodeJS.ProcessEnv = process.env) {
  const token = env.FIRM_INTAKE_TOKEN
  const key = env.FIRM_INTAKE_PUBLISHABLE_KEY
  const origin = env.FIRM_INTAKE_SUPABASE_URL
  if (!origin || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin)
    || !key?.startsWith('sb_publishable_') || !token || !/^[a-f0-9]{64}$/.test(token)) return null
  if (env.VERCEL_ENV !== 'production' && env.VERCEL_ENV !== 'preview') return null
  return { token, key, origin, preview: env.VERCEL_ENV === 'preview' }
}

function reply(status: number) {
  return Response.json({ received: status === 201 }, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function payload(request: Request) {
  const stream = request.body?.getReader()
  if (!stream) return null
  const bytes = new Uint8Array(maxBytes)
  let offset = 0
  try {
    while (true) {
      const { done, value } = await stream.read()
      if (done) break
      if (offset + value.length > maxBytes) { await stream.cancel(); return null }
      bytes.set(value, offset)
      offset += value.length
    }
    return parseLead(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset))))
  } catch { return null }
}

export async function submitFirmLead(request: Request, env: NodeJS.ProcessEnv = process.env, send = fetch) {
  const config = intakeConfig(env)
  if (!config) return reply(503)
  const host = request.headers.get('host')
  const allowed = config.preview ? [env.VERCEL_URL, env.VERCEL_BRANCH_URL] : ['firms.nestedobjects.com']
  if (!host || !allowed.includes(host) || request.headers.get('origin') !== 'https://' + host) return reply(403)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reply(415)
  if (Number(request.headers.get('content-length')) > maxBytes) return reply(413)
  const input = await payload(request)
  if (!input || (config.preview && !input.lead.email.toLowerCase().endsWith('@example.test'))) return reply(400)
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()
  if (!ip || !isIP(ip)) return reply(503)
  // Rotate the opaque throttle bucket daily. Never put a raw address into the queue.
  const bucket = createHmac('sha256', config.token).update(new Date().toISOString().slice(0,10) + '/' + ip).digest('hex')
  try {
    const response = await send(config.origin + '/rest/v1/rpc/submit_firm_inquiry', {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6500),
      headers: { 'Content-Type': 'application/json', apikey: config.key, 'x-firm-intake': config.token },
      body: JSON.stringify({ p_id: input.id, p_source: bucket, p_lead: input.lead }),
    })
    if (!response.ok) return reply(503)
    switch (await response.json()) {
      case 'received': return reply(201)
      case 'limited': return reply(429)
      case 'conflict': return reply(409)
      case 'invalid': return reply(400)
      default: return reply(503)
    }
  } catch { return reply(503) }
}
