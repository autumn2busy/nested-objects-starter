'use client'

import type { MouseEvent, ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { trackJoinFreeClick, trackSignupStarted } from '@/lib/ac-events'
import { PLAN_UIDS } from '@/lib/plan-config'

// Match the existing hosted-registration fallback in PricingInteractions.
const FREE_SIGNUP_URL = `https://nested-objects.outseta.com/auth?widgetMode=register&planUid=${PLAN_UIDS.FREE}&skipPlanOptions=true`

// These pages already gate registration to anonymous visitors. Keep the
// server-rendered links usable before hydration and with analytics blocked.
type HostedSignupLinkProps = { children: ReactNode; className: string } & (
  | { placement: 'company_guide' }
  | { placement: 'jobs'; href: string }
)

export function HostedSignupLink(props: HostedSignupLinkProps) {
  const track = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented) return
    // Jobs selects a plan family, so the eventual plan is unknown here.
    try { trackSignupStarted(props.placement === 'company_guide' ? 'Free' : undefined) } catch { /* Keep navigation native. */ }
  }
  return (
    <a
      href={props.placement === 'company_guide' ? FREE_SIGNUP_URL : props.href}
      className={props.className}
      onClick={event => { if (event.button === 0) track(event) }}
      onAuxClick={event => { if (event.button === 1) track(event) }}
    >
      {props.children}
    </a>
  )
}

type FreeSignupCtaProps = {
  placement: 'home_hero' | 'home_mobile' | 'home_starter' | 'home_final' | 'site_header'
  className?: string
  compact?: boolean
  label?: string
  showArrow?: boolean
  sourcePage?: string
}

export function FreeSignupCta({
  placement,
  className = '',
  compact = false,
  label = 'Preview Free sample',
  showArrow = true,
  sourcePage = 'homepage',
}: FreeSignupCtaProps) {
  const { isAuthenticated, isLoading } = useAuth()
  const baseClasses = compact
    ? ''
    : 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600'
  const classes = `${baseClasses} ${className}`.trim()

  const trackIntent = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isLoading || isAuthenticated || event.defaultPrevented) return

    try {
      trackSignupStarted('Free')
    } catch {
      // Analytics must never prevent the browser from following the link.
    }

    try {
      trackJoinFreeClick({
        sourcePage,
        source: placement,
        targetPlan: 'Free',
        targetPlanUid: PLAN_UIDS.FREE,
      })
    } catch {
      // Analytics must never prevent the browser from following the link.
    }
  }

  if (isLoading) {
    return (
      <button type="button" disabled aria-busy="true" data-cta-placement={placement} className={`${classes} cursor-wait opacity-75`}>
        Checking sign-in...
      </button>
    )
  }

  return (
    <a
      href={isAuthenticated ? '/inspector-dashboard' : FREE_SIGNUP_URL}
      data-cta-placement={placement}
      className={classes}
      onClick={(event) => {
        if (event.button === 0) trackIntent(event)
      }}
      onAuxClick={(event) => {
        if (event.button === 1) trackIntent(event)
      }}
    >
      {isAuthenticated ? 'Open my dashboard' : label}
      {showArrow && <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
    </a>
  )
}
