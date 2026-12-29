'use client'

import { useEffect, useRef } from 'react'
import { useAuth } from '@/components/auth-provider'
import { identifyVisitor, linkPendingSignup } from '@/lib/ac-events'
import { captureAttribution } from '@/lib/attribution'

/**
 * ActiveCampaignTracker
 *
 * Invisible component that:
 * 1. Captures UTM attribution on every page load
 * 2. Identifies the logged-in user to AC site tracking via vgo('setEmail')
 * 3. Runs inside AuthProvider so it has access to user state
 */
export function ActiveCampaignTracker() {
    const { user, isAuthenticated } = useAuth()
    const identifiedRef = useRef<string | null>(null)

    // Capture UTM parameters on every page load
    useEffect(() => {
        captureAttribution()
    }, [])

    // Authentication, the registration webhook and the anonymous event can
    // arrive in any order. This is independent of the marketing script.
    useEffect(() => {
        if (!isAuthenticated) return
        let disposed = false
        let timer: ReturnType<typeof setTimeout> | undefined
        const attempt = async (remaining: number) => {
            const result = await linkPendingSignup()
            if (!disposed && remaining && result === 'retry') {
                timer = setTimeout(() => void attempt(remaining - 1), remaining === 2 ? 2000 : 8000)
            }
        }
        void attempt(2)
        return () => {
            disposed = true
            if (timer) clearTimeout(timer)
        }
    }, [isAuthenticated, user?.sub])

    // Cancel outstanding retries when a different account takes over the tab.
    useEffect(() => {
        const email = user?.email
        if (!isAuthenticated || !email) {
            identifiedRef.current = null
            return
        }
        if (identifiedRef.current === email) return
        let attempts = 0
        let timer: number | undefined
        const identifyWhenReady = () => {
            if (window.vgo) {
                identifyVisitor(email)
                identifiedRef.current = email
            } else if (++attempts < 12) {
                timer = window.setTimeout(identifyWhenReady, 500)
            }
        }
        identifyWhenReady()
        return () => { if (timer !== undefined) window.clearTimeout(timer) }
    }, [isAuthenticated, user?.email])

    // This component renders nothing
    return null
}
