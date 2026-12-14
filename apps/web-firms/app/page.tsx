import Link from 'next/link'
import { services } from '../lib/firm-inquiry'
import { ArrowRight, BookOpen, Users, Building2, MapPin } from 'lucide-react'

const possibilities = [
  { icon: Building2, key: 'listing', action: 'Prepare a listing request' },
  { icon: Users, key: 'coverage', action: 'Describe a coverage gap' },
  { icon: BookOpen, key: 'partnership', action: 'Introduce your program' },
] as const

export default function FirmsHomePage() {
  return (
    <main id="main-content">
      <section className="hero-gradient">
        <div className="page-shell grid items-center gap-12 py-16 lg:grid-cols-[1.15fr_1fr] lg:py-24">
          <div>
            <p className="eyebrow text-emerald-300">Nested Objects for firms</p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-6xl">Looking for field inspectors or <span className="text-emerald-400">preservation crews?</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">Tell us what work you need covered and where. Request a firm listing, discuss a recruiting pilot or introduce your field program.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/partnerships?interest=listing" className="button button-bright">Request a firm listing <ArrowRight size={17} aria-hidden /></Link>
              <Link href="/inspectors" className="button button-dark">See sample profiles</Link>
            </div>
            <p className="mt-4 text-sm text-slate-400">No account needed. The demo uses fictional profiles.</p>
          </div>
          <div className="relative rounded-3xl border border-slate-700 bg-slate-900/80 p-5 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between gap-3 border-b border-slate-700 pb-5"><span className="text-sm font-semibold text-white">A more useful introduction</span><span className="demo-tag">Concept preview</span></div>
            <div className="mt-6 flex items-center gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/15 text-xl font-bold text-emerald-300" aria-hidden>MD</span><div><p className="font-bold text-white">Marcus Davis <span className="ml-1 text-xs font-normal text-slate-400">· Fictional sample</span></p><p className="mt-1 flex items-center gap-1 text-sm text-slate-300"><MapPin size={14} aria-hidden />Atlanta, GA</p></div></div>
            <div className="mt-6 space-y-3 text-sm">
              <div className="rounded-xl bg-white/5 p-4"><p className="text-slate-400">Experience & interests</p><p className="mt-1 text-white">Property condition · Occupancy verification · REO</p></div>
              <div className="rounded-xl bg-white/5 p-4"><p className="text-slate-400">Before an introduction</p><p className="mt-1 text-white">Confirm interest, coverage, credentials, and consent.</p></div>
              <div className="flex items-start gap-3 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4"><Building2 size={20} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden /><p className="text-slate-200">Your team retains qualification, onboarding, and assignment decisions.</p></div>
            </div>
            <Link href="/inspectors/insp-001" className="mt-6 flex items-center justify-between text-sm font-semibold text-emerald-300">Open this sample profile <ArrowRight size={16} aria-hidden /></Link>
          </div>
        </div>
      </section>
      <section className="page-shell py-14 sm:py-16" id="possibilities">
        <p className="eyebrow text-brand">How we can help</p>
        <h2 className="section-title">Choose a starting point.</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {possibilities.map(item => (
            <article className="b2b-card flex flex-col p-6" key={item.key}>
              <item.icon className="text-brand" size={26} aria-hidden />
              <h3 className="mt-5 text-xl font-bold">{services[item.key].title}</h3>
              <p className="mb-4 mt-3 text-sm leading-7 text-slate-600">{services[item.key].detail}</p>
              <Link className="mt-auto inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand hover:underline"
                href={'/partnerships?interest=' + item.key}>{item.action}<ArrowRight size={16} aria-hidden /></Link>
            </article>
          ))}
        </div>
      </section>
      <section className="border-y border-slate-200 bg-white">
        <div className="page-shell grid gap-12 py-16 md:grid-cols-2">
          <div><p className="eyebrow text-brand">For inspectors</p><h2 className="section-title">Looking for field work?</h2><p className="section-copy">Nested Objects helps people research firms, understand field inspection work, and use practical resources and tools to make more informed business decisions.</p><a href="https://members.nestedobjects.com" className="mt-6 inline-flex items-center gap-2 font-semibold text-brand">Visit the member platform <ArrowRight size={17} aria-hidden /></a></div>
          <div className="rounded-2xl bg-brand-light p-7 sm:p-9"><p className="eyebrow text-brand">A short platform walkthrough</p><ol className="mt-6 space-y-5">{[['01', 'Explore the sample directory', 'Search fictional profiles by location and specialty.'], ['02', 'Open a sample profile', 'See the information that could support a useful conversation.'], ['03', 'Discuss a possible collaboration', 'Agree on a practical next step, if there is a fit.']].map(([n,title,text])=><li className="flex gap-4" key={n}><span className="text-sm font-bold text-brand">{n}</span><div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p></div></li>)}</ol><Link href="/inspectors" className="button button-primary mt-7">Start the walkthrough <ArrowRight size={17} aria-hidden /></Link></div>
        </div>
      </section>
      <section className="page-shell py-16"><div className="rounded-3xl bg-brand-dark p-8 text-white sm:p-12"><p className="eyebrow text-emerald-300">Already recruiting?</p><h2 className="mt-4 text-3xl font-bold">Start with the hiring post you already have.</h2><p className="mt-4 max-w-2xl leading-relaxed text-slate-300">Share your public posting or application link, priority counties and the work you need covered. We’ll confirm the details with you before anything is shared.</p><Link href="/partnerships" className="button button-bright mt-7">Get started <ArrowRight size={17} aria-hidden /></Link></div></section>
    </main>
  )
}
