import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, MessageCircle, ClipboardList, UserCheck } from 'lucide-react'
export const metadata: Metadata = { title: 'How it works', alternates: { canonical: '/dashboard' }, description: 'How Nested Objects reviews firm listings, recruiting requests and partnership proposals.' }
const steps = [
  { icon: MessageCircle, title: 'Share your priorities', text: 'Send your firm’s website or an existing recruiting post, the work involved and the counties or audience you want to reach.', outcome: 'We check the company and the application route.' },
  { icon: ClipboardList, title: 'Review the details', text: 'For a listing, approve the text and what may be shared. For recruiting or a partnership, agree on requirements, payment terms, timing and scope.', outcome: 'Your approval comes before publication or paid work.' },
  { icon: UserCheck, title: 'Confirm before connecting', text: 'For any proposed inspector introduction, confirm interest, consent, and the facts your team needs. Your team controls qualification and onboarding.', outcome: 'An agreed process, with no assumed availability or placement guarantee.' },
]
export default function CollaborationPage() {
  return <main id="main-content" className="page-shell py-12 sm:py-16">
    <p className="eyebrow text-brand">How it works</p><h1 className="section-title max-w-3xl">From your first request to an agreed plan.</h1><p className="section-copy max-w-3xl">Send your hiring post or program idea. We’ll confirm what you want shared and agree on the next step with you.</p>
    <div className="mt-10 grid gap-5 md:grid-cols-3">{steps.map((step,index)=><article className="b2b-card p-7" key={step.title}><div className="flex items-center justify-between text-brand"><step.icon size={26} aria-hidden /><span className="text-sm font-bold">0{index+1}</span></div><h2 className="mt-7 text-xl font-bold">{step.title}</h2><p className="mt-4 text-sm leading-7 text-slate-600">{step.text}</p><p className="mt-6 border-t border-slate-200 pt-5 text-sm font-semibold leading-6 text-brand">{step.outcome}</p></article>)}</div>
    <div className="mt-10 rounded-2xl bg-brand-light p-8"><h2 className="text-2xl font-bold">Keep your existing workflow.</h2><p className="mt-4 max-w-3xl leading-7 text-slate-600">You choose your contractors, assign work and pay them directly. We confirm deliverables and fees with you before any paid service starts.</p><Link href="/partnerships" className="button button-primary mt-6">Prepare a request <ArrowRight size={17} aria-hidden /></Link></div>
  </main>
}
