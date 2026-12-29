import 'server-only'

type Connection = { origin: string; key: string }

// These RPC and hold clients use a legacy service-role JWT as a bearer token.
// This is a configuration check only. Supabase still authenticates every request.
function connection(origin?: string, key?: string): Connection | null {
  const project = origin?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co$/)
  if (!origin || !project || !key || key.length > 8192 || /\s/.test(key)) return null
  const parts = key.split('.')
  if (parts.length !== 3 || parts.some(part => !part)) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    if (payload?.role !== 'service_role') return null
    if (payload.ref !== undefined && payload.ref !== project[1]) return null
    if (payload.exp !== undefined && (!Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now())) return null
    return { origin, key }
  } catch {
    return null
  }
}

export function profileConnection() {
  return connection(process.env.FIRM_SUPABASE_URL, process.env.FIRM_SUPABASE_SERVICE_ROLE_KEY)
}

export function holdConnection() {
  return connection(process.env.FIRM_OFFBOARDING_SUPABASE_URL, process.env.FIRM_OFFBOARDING_SUPABASE_SERVICE_ROLE_KEY)
}

export function appOrigin(): string | null {
  const origin = process.env.FIRMS_APP_ORIGIN
  if (!origin) return null
  try {
    const url = new URL(origin)
    return url.protocol === 'https:' && url.origin === origin ? origin : null
  } catch {
    return null
  }
}

// Never offer a redirect to sign-in when the return flow is missing a dependency.
export function firmLoginReady(): boolean {
  return process.env.FIRM_PROFILE_ENABLED === 'true' && !!appOrigin() &&
    !!process.env.OUTSETA_API_KEY?.trim() && !!process.env.OUTSETA_API_SECRET?.trim() &&
    !!profileConnection() && !!holdConnection()
}
