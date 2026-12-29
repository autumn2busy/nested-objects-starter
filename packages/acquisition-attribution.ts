/** Campaign attribution shared by the public and member sites. Never forwards identity or calculator inputs. */
export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const
export const GA4_ACQUISITION_FIELDS = [
  'source_page', 'entry_page', 'cta_source', 'reason', 'target_plan', 'current_plan', 'widget_mode', 'is_authenticated',
  ...UTM_KEYS, ...UTM_KEYS.map(key => `first_${key}`), ...UTM_KEYS.map(key => `last_${key}`),
] as const
type Attribution = Record<string, string>
const FIRST_KEY = 'ac_utm_first_touch'
const LAST_KEY = 'ac_utm_last_touch'

// A category is enough to distinguish an organic visit from a campaign.
// Never retain a referring URL, search term, username or unknown hostname.
const REFERRERS: Record<string, string[]> = {
  google: ['google.com', 'google.ca', 'google.co.uk', 'google.com.au'],
  bing: ['bing.com'], yahoo: ['search.yahoo.com'], duckduckgo: ['duckduckgo.com'],
  facebook: ['facebook.com', 'fb.com'], instagram: ['instagram.com'],
  linkedin: ['linkedin.com', 'lnkd.in'], youtube: ['youtube.com', 'youtu.be'],
  tiktok: ['tiktok.com'], reddit: ['reddit.com', 'redd.it'], x: ['x.com', 'twitter.com', 't.co'],
  chatgpt: ['chatgpt.com', 'chat.openai.com'], perplexity: ['perplexity.ai'],
}

export function safeFirstReferrer(value: unknown): string | undefined {
  return typeof value === 'string' && (value === 'other' || Object.prototype.hasOwnProperty.call(REFERRERS, value)) ? value : undefined
}

function referringSite(): URL | undefined {
  if (typeof document === 'undefined' || !document.referrer) return undefined
  try {
    const ref = new URL(document.referrer)
    if (!['https:', 'http:'].includes(ref.protocol) || ref.username || ref.password || ref.origin === window.location.origin) return undefined
    return ref
  } catch { return undefined }
}

function referrerCategory(ref: URL | undefined): string | undefined {
  if (!ref) return undefined
  const host = ref.hostname.toLowerCase().replace(/\.$/, '')
  const matches = (domain: string) => host === domain || host.endsWith('.' + domain)
  if (['nestedobjects.com', 'outseta.com', 'stripe.com', 'activehosted.com', 'vercel.app',
    'auth0.com', 'microsoftonline.com', 'appleid.apple.com', 'login.live.com', 'paypal.com'].some(matches)
    || /(^|\.)(?:accounts?|auth|checkout|login|mail|oauth|payments?|signin|sso)\./.test(host)
    || !host.includes('.') || !/[a-z]$/.test(host)) return undefined
  for (const [category, domains] of Object.entries(REFERRERS)) {
    if (domains.some(matches)) return category
  }
  return 'other'
}

function safeValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  // Campaign labels, not emails, links, tokens, free-form objects or phone numbers.
  if (!text || text.length > 160 || /[@<>\r\n]|https?:|\b\d[\d ()+.-]{7,}\d\b/i.test(text)) return undefined
  return text
}

export function safePage(value: unknown): string | undefined {
  const text = safeValue(value)
  if (!text) return undefined
  const path = text.split(/[?#]/)[0]
  if (/^\/\/|[%\\:]|(?:^|\/)\.\.(?:\/|$)/.test(path)) return undefined
  if (/^\/(?:firms|members|profiles)\//.test(path)) return `/${path.split('/')[1]}/[id]`
  if (/^\/(?:api|admin|auth|login|settings|account|checkout|billing|inspector-dashboard|profile)(?:\/|$)/i.test(path)) return undefined
  return path
}

function sanitize(value: unknown): Attribution {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const input = value as Record<string, unknown>
  const output: Attribution = {}
  for (const key of UTM_KEYS) {
    const text = safeValue(input[key])
    if (text) output[key] = text
  }
  const page = safePage(input.landing_page)
  if (page) output.landing_page = page
  const referrer = safeFirstReferrer(input.first_referrer)
  if (referrer) output.first_referrer = referrer
  return output
}

function read(name: 'localStorage' | 'sessionStorage', key: string): Attribution {
  if (typeof window === 'undefined') return {}
  try { return sanitize(JSON.parse(window[name].getItem(key) || '{}')) } catch { return {} }
}

function write(name: 'localStorage' | 'sessionStorage', key: string, value: Attribution) {
  try { window[name].setItem(key, JSON.stringify(value)) } catch { /* Storage denial must not block navigation. */ }
}

export function currentAttribution(): Attribution {
  if (typeof window === 'undefined') return {}
  const query = new URLSearchParams(window.location.search)
  const input: Record<string, unknown> = { landing_page: query.get('entry_page') || window.location.pathname }
  for (const key of UTM_KEYS) input[key] = query.get(key)
  return sanitize(input)
}

function captureTouches() {
  const current = currentAttribution()
  let first = read('sessionStorage', FIRST_KEY)
  const newVisit = Object.keys(first).length === 0
  if (newVisit) {
    const query = new URLSearchParams(window.location.search)
    const inherited: Attribution = {}
    for (const key of UTM_KEYS) {
      const value = safeValue(query.get(`first_${key}`))
      if (value) inherited[key] = value
    }
    const ref = referringSite()
    const publicHandoff = ref && window.location.origin === 'https://members.nestedobjects.com'
      && ['https://nestedobjects.com', 'https://www.nestedobjects.com'].includes(ref.origin)
    // An originally untagged visit must stay untagged even if the member link has a later campaign.
    first = Object.keys(inherited).length || (publicHandoff && safePage(query.get('entry_page'))) ? inherited : { ...current }
    if (current.landing_page) first.landing_page = current.landing_page
    const referral = publicHandoff ? safeFirstReferrer(query.get('first_referrer')) : referrerCategory(ref)
    if (referral) first.first_referrer = referral
    write('sessionStorage', FIRST_KEY, first)
  }
  // A previous visitor or another tab must not supply the campaign for this signup.
  // Preserve the legacy last-touch mirror but only read the current tab's journey.
  const hasCampaign = UTM_KEYS.some(key => current[key])
  const last = newVisit || hasCampaign ? current : read('sessionStorage', LAST_KEY)
  if (newVisit || hasCampaign) {
    write('sessionStorage', LAST_KEY, current)
    write('localStorage', LAST_KEY, current)
  }
  return { first, last }
}

export function captureJourneyAttribution(): void {
  if (typeof window !== 'undefined') captureTouches()
}

export function journeyAttribution(): Attribution {
  if (typeof window === 'undefined') return {}
  const { first, last } = captureTouches()
  const context: Record<string, string> = {}
  for (const key of UTM_KEYS) {
    if (last[key]) context[key] = last[key]
    if (first[key]) context[`first_${key}`] = first[key]
    if (last[key]) context[`last_${key}`] = last[key]
  }
  if (first.landing_page) context.landing_page = first.landing_page
  if (first.first_referrer) context.first_referrer = first.first_referrer
  return context
}

/** Decorate only owned cross-site marketing handoffs and hosted registration. No internal UTMs or billing/login changes. */
export function decorateAcquisitionUrl(href: string, source?: string): string {
  if (typeof window === 'undefined') return href
  try {
    const origin = window.location.origin
    const destination = new URL(href, origin)
    if (destination.protocol !== 'https:' || destination.port || destination.username || destination.password) return href
    const isMemberHandoff = destination.hostname === 'members.nestedobjects.com' && destination.origin !== origin
      && !!safePage(destination.pathname)
    const isRegistration = destination.hostname === 'nested-objects.outseta.com'
      && destination.pathname === '/auth' && destination.searchParams.get('widgetMode') === 'register'
    if (!isMemberHandoff && !isRegistration) return href
    const attribution = journeyAttribution()
    if (isMemberHandoff && attribution.first_referrer) destination.searchParams.set('first_referrer', attribution.first_referrer)
    const destinationHasCampaign = UTM_KEYS.some(key => destination.searchParams.has(key))
    for (const key of UTM_KEYS) {
      // Explicit campaign on a destination takes precedence over the current campaign.
      if (!destinationHasCampaign && attribution[key]) destination.searchParams.set(key, attribution[key])
    }
    for (const key of UTM_KEYS) {
      const first = safeValue(attribution[`first_${key}`])
      if (first && !destination.searchParams.has(`first_${key}`)) destination.searchParams.set(`first_${key}`, first)
    }
    const entry = safePage(attribution.landing_page || window.location.pathname)
    if (entry && !destination.searchParams.has('entry_page')) destination.searchParams.set('entry_page', entry)
    const label = safeValue(source) || safePage(window.location.pathname)
    if (label && !destination.searchParams.has('source')) destination.searchParams.set('source', label)
    return destination.href
  } catch { return href }
}

/** Every key is reset so GTM's persistent data-layer model cannot leak a previous CTA's plan/UTMs into the next event. */
export function acquisitionGa4Data(input: Record<string, unknown> = {}): Record<string, string | boolean | null> {
  const output: Record<string, string | boolean | null> = Object.fromEntries(GA4_ACQUISITION_FIELDS.map(key => [key, null]))
  output.source_page = safePage(input.sourcePage) || safePage(typeof window === 'undefined' ? undefined : window.location.pathname) || null
  output.entry_page = safePage(input.landing_page) || null
  for (const key of [...UTM_KEYS, ...UTM_KEYS.map(key => `first_${key}`), ...UTM_KEYS.map(key => `last_${key}`)]) {
    output[key] = safeValue(input[key]) || null
  }
  output.cta_source = safeValue(input.source) || null
  output.reason = safeValue(input.reason) || null
  const plans = new Set(['free', 'pro', 'elite', 'agency', 'starter', 'founders', 'member', 'anonymous', 'unknown'])
  const plan = (value: unknown) => typeof value === 'string' && plans.has(value.toLowerCase()) ? value.toLowerCase() : null
  output.target_plan = plan(input.targetPlan ?? input.plan)
  output.current_plan = plan(input.currentPlan ?? input.fromPlan)
  output.widget_mode = ['register', 'register_redirect', 'profile_plan_change', 'login'].includes(String(input.mode)) ? String(input.mode) : null
  output.is_authenticated = typeof input.isAuthenticated === 'boolean' ? input.isAuthenticated : null
  return output
}

export function isIntentPage(path: string): boolean {
  return ['/', '/membership-pricing', '/pricing', '/hiring-firms', '/tools', '/guides', '/welcome'].includes(path)
    || path.startsWith('/guides/') || path.startsWith('/hiring-firms/')
    || path === '/inspector-resource-center' || path.startsWith('/inspector-resource-center/readiness-guides')
}

export function decorateJourneyLinks(): void {
  for (const anchor of Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
    decorateAnchor(anchor)
  }
}

function decorateAnchor(anchor: HTMLAnchorElement) {
  const current = anchor.getAttribute('href') || ''
  const original = current === anchor.dataset.acquisitionDecorated
    ? anchor.dataset.acquisitionHref || current : current
  const decorated = decorateAcquisitionUrl(original, anchor.dataset.ctaPlacement || anchor.dataset.acquisitionSource)
  if (decorated !== current) {
    anchor.dataset.acquisitionHref = original
    anchor.dataset.acquisitionDecorated = decorated
    anchor.href = decorated
  }
  return { original, decorated }
}

export function decorateJourneyClick(event: Event): void {
  const target = event.target
  if (!(target instanceof Element)) return
  const anchor = target.closest<HTMLAnchorElement>('a[href]')
  if (!anchor) return
  const { original, decorated } = decorateAnchor(anchor)
  if ((event.type === 'click' || event.type === 'auxclick') && decorated !== original) {
    const analytics = window as Window & { dataLayer?: Array<Record<string, unknown>> }
    analytics.dataLayer = analytics.dataLayer || []
    analytics.dataLayer.push({ event: 'acquisition_cta_click', acquisition: acquisitionGa4Data({
      ...journeyAttribution(), sourcePage: window.location.pathname,
      source: anchor.dataset.ctaPlacement || anchor.dataset.acquisitionSource || window.location.pathname,
    }) })
  }
}
