'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/auth-provider'
import { PLAN_UIDS } from '@/lib/plan-config'
import { InspectorStartGuide } from './inspector-start-guide'

export function OnboardingWidget({ showGuide = true }: { showGuide?: boolean } = {}) {
  const [isVisible, setIsVisible] = useState(true)
  const { isLoading, isAuthenticated, planUid } = useAuth()
  const canReviewEmail = !isLoading && isAuthenticated && planUid === PLAN_UIDS.FREE
  if (!showGuide && !canReviewEmail) return null

  // Hiding guidance is not completing onboarding. No profile write or marketing
  // tag belongs here; the member can reopen the guide during this visit.
  return (
    <section aria-label={showGuide ? 'Getting started as an inspector' : 'Email preferences'}>
      {canReviewEmail && (
        <Link
          href="/welcome#lifecycle-email-heading"
          prefetch={false}
          className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-950 hover:border-teal-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-copper"
        >
          <span>Want inspector tips and occasional membership offers by email?</span>
          <span className="font-semibold underline underline-offset-4">Review optional emails</span>
        </Link>
      )}
      {showGuide && (
        <div className="my-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-600">Your next step</p>
          <button
            type="button"
            onClick={() => setIsVisible((visible) => !visible)}
            aria-expanded={isVisible}
            className="min-h-11 rounded-md px-3 text-sm font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-copper"
          >
            {isVisible ? 'Hide for now' : 'Show getting-started guide'}
          </button>
        </div>
      )}
      {showGuide && isVisible && <InspectorStartGuide />}
    </section>
  )
}
