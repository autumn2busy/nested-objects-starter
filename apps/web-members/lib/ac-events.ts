import { isVerificationTraffic } from './verification-traffic'
/**
 * ActiveCampaign and GA4 client-side event tracking.
 *
 * GA4/GTM events fire for anonymous and authenticated visitors.
 * Events are persisted through /api/conversion-events. Authenticated member
 * events are also forwarded to ActiveCampaign from that server route.
 */

import { acquisitionGa4Data, journeyAttribution } from '../../../packages/acquisition-attribution'

declare global {
    interface Window {
        vgo?: (...args: any[]) => void
        gtag?: (...args: any[]) => void
        dataLayer?: Array<Record<string, unknown>>
    }
}

type EventData = Record<string, any>

const ANONYMOUS_ID_KEY = 'nested_objects_anonymous_id'
const SESSION_ID_KEY = 'nested_objects_conversion_session_id'

// A hosted signup may return in a different tab. Keep only a short-lived
// pointer to the anonymous receipt. No email, referrer, cookie or token here.
const PENDING_SIGNUP = 'nested_objects_pending_signup_v1'
const PENDING_TTL = 48 * 60 * 60 * 1000

function rememberSignup(eventId: string, anonymousId: string, sessionId: string, startedAt: number) {
    try {
        const previous = window.localStorage.getItem(PENDING_SIGNUP)
        if (previous) {
            const old = JSON.parse(previous)
            // Concurrent signups in different tabs share localStorage. Don't
            // pick a winner if their separate sessions overlap.
            if (old.anonymousId === anonymousId && old.sessionId !== sessionId &&
                startedAt - old.startedAt < PENDING_TTL) {
                window.localStorage.setItem(PENDING_SIGNUP, JSON.stringify({ anonymousId, startedAt, ambiguous: true }))
                return
            }
        }
        window.localStorage.setItem(PENDING_SIGNUP, JSON.stringify({ eventId, anonymousId, sessionId, startedAt }))
    } catch { /* A visitor can still register without browser storage. */ }
}

export function clearSignupJourney() {
    for (const [storage, keys] of [
        ['localStorage', [PENDING_SIGNUP, ANONYMOUS_ID_KEY, 'ac_utm_last_touch']],
        ['sessionStorage', [SESSION_ID_KEY, 'ac_utm_first_touch', 'ac_utm_last_touch']],
    ] as const) {
        try { for (const key of keys) window[storage].removeItem(key) } catch { /* Storage may be unavailable. */ }
    }
}

export async function linkPendingSignup(): Promise<'done' | 'retry'> {
    try {
        const raw = window.localStorage.getItem(PENDING_SIGNUP)
        if (!raw) return 'done'
        const clear = () => {
            if (window.localStorage.getItem(PENDING_SIGNUP) === raw) window.localStorage.removeItem(PENDING_SIGNUP)
        }
        const { eventId, anonymousId, startedAt } = JSON.parse(raw)
        const age = Date.now() - startedAt
        if (!Number.isFinite(age) || age < 0 || age > PENDING_TTL ||
            typeof eventId !== 'string' || !/^event:[a-z0-9-]{10,100}$/i.test(eventId) ||
            !anonymousId || window.localStorage.getItem(ANONYMOUS_ID_KEY) !== anonymousId) {
            clear()
            return 'done'
        }
        const response = await fetch('/api/signup-attribution', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eventId, anonymousId }),
        })
        if (response.status === 204 || response.status === 400) clear()
        if (response.status === 202 || response.status === 401 || response.status >= 500) return 'retry'
    } catch { return 'retry' }
    return 'done'
}

function createClientId(prefix: string): string {
    const randomPart = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`
    return `${prefix}:${randomPart}`
}

function getStoredId(storageName: 'localStorage' | 'sessionStorage', key: string, prefix: string): string {
    try {
        const storage = window[storageName]
        const existing = storage.getItem(key)
        if (existing) return existing

        const created = createClientId(prefix)
        storage.setItem(key, created)
        return created
    } catch {
        return createClientId(prefix)
    }
}

function getAttributionContext(): EventData {
    if (typeof window === 'undefined') return {}
    const query = new URLSearchParams(window.location.search)
    const context: EventData = { ...journeyAttribution(), sourcePage: window.location.pathname }
    for (const key of ['source', 'reason']) {
        const value = query.get(key)
        if (value) context[key] = value
    }
    return context
}

/**
 * Identify the current visitor by email.
 * Once called, subsequent AC site tracking is attributed to this contact.
 */
export function identifyVisitor(email: string): void {
    if (typeof window === 'undefined' || !window.vgo) return
    window.vgo('setEmail', email)
}

/**
 * Fire a canonical product event to GA4/GTM and best-effort ActiveCampaign.
 */
export function trackEvent(eventName: string, eventData?: EventData): void {
    if (typeof window === 'undefined') return

    const payload = cleanEventData({
        ...getAttributionContext(),
        ...eventData,
    })
    const anonymousId = getStoredId('localStorage', ANONYMOUS_ID_KEY, 'anon')
    const sessionId = getStoredId('sessionStorage', SESSION_ID_KEY, 'session')
    const occurredAt = new Date().toISOString()
    const clientEventId = createClientId('event')
    if (eventName === 'signup_started' && !isVerificationTraffic(payload)) {
        rememberSignup(clientEventId, anonymousId, sessionId, Date.parse(occurredAt))
    }

    // Correlated checkout diagnostics stay in the private first-party ledger.
    // Do not expand marketing-provider configuration or leak correlation IDs.
    if (eventName !== 'checkout_handoff') trackGa4Event(eventName, payload)

    fetch('/api/conversion-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            event: eventName,
            eventData: payload,
            anonymousId,
            sessionId,
            occurredAt,
            clientEventId,
        }),
        credentials: 'same-origin',
        keepalive: true,
    }).catch(() => {
        // Tracking should never interrupt the member experience.
    })
}

/**
 * Fire directly to GA4/GTM. Useful when AC attribution is not available yet.
 */
export function trackGa4Event(eventName: string, eventData?: EventData): void {
    if (typeof window === 'undefined') return
    // Verification stays in the private ledger, including direct GA4 calls.
    if (isVerificationTraffic({ ...getAttributionContext(), ...eventData })) return

    const acquisitionEvent = ['pricing_view', 'pricing_cta_click', 'join_free_click', 'signup_started',
        'upgrade_clicked', 'upgrade_started', 'outseta_modal_open', 'paywall_hit'].includes(eventName)
    const payload = acquisitionEvent ? acquisitionGa4Data(eventData) : cleanEventData(eventData)
    delete payload.first_referrer

    if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, acquisitionEvent ? { ...payload, send_to: 'G-NCQC8C8V6J' } : payload)
        return
    }

    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({
        ...payload,
        event: eventName,
        ...(acquisitionEvent ? { acquisition: payload } : {}),
    })
}

function cleanEventData(eventData?: EventData): EventData {
    if (!eventData) return {}

    return Object.fromEntries(
        Object.entries(eventData).filter(([, value]) => value !== undefined)
    )
}

export function trackToolUsed(toolName: string): void {
    trackEvent('tool_used', { tool: toolName })
}

export function trackAiResumeGenerated(): void {
    trackEvent('ai_resume_generated')
}

export function trackAiConciergeUsed(): void {
    trackEvent('ai_concierge_used')
}

export function trackTrainingStarted(moduleId: string): void {
    trackEvent('training_started', { moduleId })
}

export function trackTrainingCompleted(moduleId: string, score?: number): void {
    trackEvent('training_completed', { moduleId, score })
}

export function trackProfileCompleted(completeness: number): void {
    trackEvent('profile_completed', { completeness })
}

export function trackDirectoryViewed(eventData?: EventData): void {
    trackEvent('directory_viewed', eventData)
}

export function trackUpgradeClicked(sourcePage: string, targetPlan?: string, eventData?: EventData): void {
    trackEvent('upgrade_clicked', { sourcePage, targetPlan, ...eventData })
}

export function trackSignupStarted(plan?: string): void {
    trackEvent('signup_started', { plan })
}

export function trackSignupCompleted(plan?: string): void {
    trackEvent('signup_completed', { plan })
}

export function trackPricingView(eventData?: EventData): void {
    trackEvent('pricing_view', eventData)
}

export function trackPricingCtaClick(eventData?: EventData): void {
    trackEvent('pricing_cta_click', eventData)
}

export function trackJoinFreeClick(eventData?: EventData): void {
    trackEvent('join_free_click', eventData)
}

export function trackOutsetaModalOpen(eventData?: EventData): void {
    trackEvent('outseta_modal_open', eventData)
}

export function trackUpgradeStarted(eventData?: EventData): void {
    trackEvent('upgrade_started', eventData)
}

export function trackStartTrial(eventData?: EventData): void {
    trackEvent('start_trial', eventData)
}

export function trackFirmView(eventData?: EventData): void {
    trackEvent('firm_view', eventData)
}

export function trackPaywallHit(eventData?: EventData): void {
    trackEvent('paywall_hit', eventData)
}
