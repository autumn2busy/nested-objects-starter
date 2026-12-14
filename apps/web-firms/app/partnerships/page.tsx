import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CheckCircle2 } from 'lucide-react'
import { getInterest, inquiryInbox, services, type Interest } from '../../lib/firm-inquiry'
import { InquiryBuilder } from './InquiryBuilder'

export const metadata: Metadata = {
  title: 'Request a listing or discuss a partnership',
  description: 'Introduce your firm, request a listing or discuss recruiting and field programs with Nested Objects.',
}

export default function PartnershipsPage({ searchParams }: { searchParams?: { interest?: string | string[] } }) {
  const interest = getInterest(searchParams?.interest)
  return (
    <main id="main-content" className="page-shell py-10 sm:py-16">
      <p className="eyebrow text-brand">Get started</p>
      <h1 className="section-title">What does your team need?</h1>
      <p className="section-copy max-w-2xl">Choose a starting point and prepare a short message for our team. No account needed.</p>
      <nav aria-label="Type of request" className="mt-7 grid gap-3 md:grid-cols-3">
        {(Object.keys(services) as Interest[]).map(key => {
          const current = interest === key
          return (
            <Link key={key} href={'/partnerships?interest=' + key + '#request'}
              aria-current={current ? 'page' : undefined}
              className={'flex items-center justify-between rounded-xl border px-5 py-4 text-sm font-bold ' +
                (current ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white hover:border-brand')}>
              {services[key].title}
              {current ? <CheckCircle2 aria-hidden size={18} /> : <ArrowRight aria-hidden size={17} />}
            </Link>
          )
        })}
      </nav>
      <div id="request" className="mt-7 grid items-start gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
        <InquiryBuilder key={interest} interest={interest} />
        <aside className="space-y-6">
          <div className="rounded-2xl bg-brand-light p-6 sm:p-8">
            <h2 className="text-xl font-bold">What happens after you send it?</h2>
            <p className="mt-3 text-sm leading-7 text-slate-700">{services[interest].next}</p>
            <h3 className="mt-6 border-t border-brand/20 pt-5 font-bold">Scope and pricing</h3>
            <p className="mt-2 text-sm leading-7 text-slate-700">If paid work makes sense, we’ll agree on deliverables, timing and price in writing before it begins. Your team keeps control of hiring and assignments.</p>
          </div>
          <div className="px-2 sm:px-6">
            <h2 className="text-lg font-bold">Already have a hiring post or brief?</h2>
            <p className="mt-2 text-sm leading-7 text-slate-600">Email us the public link or reply in your existing conversation. Include your priority areas and tell us which details we may share.</p>
            <a className="mt-2 inline-flex min-h-11 items-center gap-1 font-bold text-brand underline" href={'mailto:' + inquiryInbox}>{inquiryInbox}<ArrowUpRight size={16} aria-hidden /></a>
            <Link className="mt-4 flex items-center gap-2 text-sm font-semibold text-brand" href="/inspectors">Explore fictional inspector profiles <ArrowRight size={16} aria-hidden /></Link>
          </div>
        </aside>
      </div>
    </main>
  )
}
