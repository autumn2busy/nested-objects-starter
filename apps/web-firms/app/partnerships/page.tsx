import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CheckCircle2 } from 'lucide-react'
import { getInterest, inquiryInbox, services, type Interest } from '../../lib/firm-inquiry'
import { offers } from '../../lib/firm-offers'
import { intakeConfig } from '../../lib/firm-leads'
import { InquiryBuilder } from './InquiryBuilder'

export const metadata: Metadata = {
  title: 'Firm listings, recruiting and partnerships',
  alternates: { canonical: '/partnerships' },
  description: 'Introduce your firm, request a listing or discuss recruiting and field programs with Nested Objects.',
}

export default async function PartnershipsPage({ searchParams }: { searchParams: Promise<{ interest?: string | string[] }> }) {
  const intake = intakeConfig()
  const interest = getInterest((await searchParams).interest)
  const partner = interest === 'partnership'
  return (
    <main id="main-content" className="page-shell py-10 sm:py-16">
      <p className="eyebrow text-brand">Get started</p>
      <h1 className="section-title">What does your team need?</h1>
      <p className="section-copy max-w-2xl">Choose a service and review your request. {intake ? 'Submit it here or use your email app.' : 'Send it from your email app or copy it into an existing conversation.'} No account needed.</p>
      <nav aria-label="Type of request" className="mt-7 grid gap-3 md:grid-cols-3">
        {(Object.keys(services) as Interest[]).map(key => {
          const current = interest === key
          return (
            <Link key={key} href={'/partnerships?interest=' + key + '#request'}
              aria-current={current ? 'page' : undefined}
              className={'flex min-h-12 items-center justify-between gap-3 rounded-xl border px-5 py-4 text-sm font-bold ' +
                (current ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white hover:border-brand')}>
              {services[key].title}
              {current ? <CheckCircle2 aria-hidden size={18} /> : <ArrowRight aria-hidden size={17} />}
            </Link>
          )
        })}
      </nav>
      <div id="request" className="mt-8">
        <InquiryBuilder key={interest} interest={interest} choices={offers[interest]} direct={Boolean(intake)} preview={intake?.preview}>
          <aside className="space-y-6">
            <div className="rounded-2xl bg-brand-light p-6 sm:p-8">
              <h2 className="text-xl font-bold">What happens after you send it?</h2>
              <p className="mt-3 text-sm leading-7 text-slate-700">{services[interest].next}</p>
              {partner ? null : <>
                <h3 className="mt-6 border-t border-brand/20 pt-5 font-bold">Before any paid work</h3>
                <p className="mt-2 text-sm leading-7 text-slate-700">We agree on deliverables, timing and price in writing. Choosing an option here won’t start a service or subscription.</p>
              </>}
            </div>
            <div className="px-2 sm:px-6">
              <h2 className="text-lg font-bold">{partner ? 'Already have a program brief?' : 'Already have a hiring post?'}</h2>
              <p className="mt-2 text-sm leading-7 text-slate-600">{partner
                ? 'Send a public link and tell us who the program is for. We’ll discuss details privately.'
                : 'Email us the public link or reply in your existing conversation. Include your priority areas and tell us which details we may share.'}</p>
              <a className="mt-2 inline-flex min-h-11 items-center gap-1 font-bold text-brand underline" href={'mailto:' + inquiryInbox}>{inquiryInbox}<ArrowUpRight size={16} aria-hidden /></a>
              <Link className="mt-4 flex items-center gap-2 text-sm font-semibold text-brand" href="/inspectors">Explore fictional inspector profiles <ArrowRight size={16} aria-hidden /></Link>
            </div>
          </aside>
        </InquiryBuilder>
      </div>
    </main>
  )
}
