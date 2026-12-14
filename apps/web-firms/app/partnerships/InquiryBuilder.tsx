'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Copy, Mail, Pencil } from 'lucide-react'
import { emailDraft, inquiryInbox, requestText, services, type Inquiry, type Interest, type Offer } from '../../lib/firm-inquiry'

const blank: Inquiry = { company: '', scope: '', area: '', route: '' }

type Props = { interest: Interest; choices: readonly Offer[]; children: ReactNode }

export function InquiryBuilder({ interest, choices, children }: Props) {
  const [input, setInput] = useState(blank)
  const [optionId, setOptionId] = useState(interest === 'listing' ? 'basic' : '')
  const [review, setReview] = useState(false)
  const [notice, setNotice] = useState('')
  const message = useRef<HTMLTextAreaElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const previousStep = useRef(review)
  useEffect(() => {
    if (previousStep.current !== review) {
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'start' })
      previousStep.current = review
    }
  }, [review])
  const svc = services[interest]
  const partner = interest === 'partnership'
  const selected = partner ? undefined : choices.find(choice => choice.id === optionId && choice.interest === interest)
  const body = partner || selected ? requestText(interest, input, selected) : ''
  const uri = emailDraft(interest, body, selected)
  const fields: [keyof Inquiry, string, string, number][] = [
    ['company', 'Company name or website', 'Your business name or public website', 100],
    ['scope', partner ? 'What would you like to do together?' : 'What work do you need covered?', svc.example, 220],
    ['area', partner ? 'Who do you want to reach?' : 'Priority counties or ZIP codes and state', partner ? 'Residential field inspectors' : 'County and state, or a list of ZIP codes', 140],
    ['route', svc.route, partner ? 'Public link to your product or program' : 'Vendor application link or recruiting inbox', 220],
  ]

  async function copy() {
    try {
      await navigator.clipboard.writeText(body)
      setNotice('Copied. Paste it into your email or current conversation.')
    } catch {
      message.current?.select()
      setNotice('Select and copy the message above, then paste it into your email.')
    }
  }

  return (
    <form onSubmit={event => { event.preventDefault(); if (body) setReview(true) }}>
      <p className="eyebrow text-brand">{review ? '02 / Review' : '01 / Your request'}</p>
      <h2 ref={heading} tabIndex={-1} className="mt-3 scroll-mt-12 text-2xl font-bold tracking-tight">{review ? 'Review your message' : svc.title}</h2>
      {!review ? <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{svc.detail}</p> : null}
      {!review && !partner ? (
        <fieldset className="mt-5 min-w-0">
          <legend className="text-sm font-semibold">{interest === 'listing' ? 'Choose a listing for review' : 'Which service would you like to discuss?'}</legend>
          <p className="mt-1 text-sm text-slate-600">This is an inquiry only. Selecting an option won’t start a service or charge you.</p>
          <div className={'mt-4 grid gap-4 ' + (interest === 'listing' ? 'md:grid-cols-2' : 'lg:grid-cols-3')}>
            {choices.map(choice => (
              <label key={choice.id} className={'flex min-w-0 cursor-pointer flex-col rounded-2xl border p-5 transition-colors focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 ' +
                (selected?.id === choice.id ? 'border-brand bg-brand-light' : 'border-slate-200 bg-white hover:border-brand')}>
                <span className="flex items-center justify-between gap-3">
                  <span className="text-xl font-bold tracking-tight text-brand">{choice.price}</span>
                  <input type="radio" className="h-5 w-5 shrink-0 accent-brand" name="service" value={choice.id}
                    checked={selected?.id === choice.id} required onChange={() => setOptionId(choice.id)}
                    aria-label={choice.title + ', ' + choice.price} aria-describedby={'details-' + choice.id} />
                </span>
                <span className="mt-2 text-lg font-bold leading-6">{choice.title}</span>
                <span id={'details-' + choice.id} className="mt-3 block text-sm leading-6 text-slate-700">
                  <span className="block font-semibold">{choice.summary}</span>
                  {choice.details.map(line => (
                    <span key={line} className="mt-3 flex gap-2">
                      <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                      <span>{line}</span>
                    </span>
                  ))}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="mt-7 grid items-start gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
        <div className="b2b-card min-w-0 p-5 sm:p-8">
          {review ? (
            <div className="space-y-4">
              {selected ? <p className="text-sm font-bold text-brand">{selected.title} · {selected.price}</p> : null}
              <label className="block text-sm font-semibold">
                Message for {inquiryInbox}
                <textarea ref={message} readOnly value={body} className="field mt-3 min-h-72 resize-y font-normal leading-6" />
              </label>
              <p className="text-sm leading-6 text-slate-600">Nothing has been sent. Send the draft from your email app or copy it into your conversation with us.</p>
              <div className="flex flex-wrap gap-3">
                {uri && <button className="button button-primary" type="button" onClick={() => window.location.assign(uri)}><Mail size={17} aria-hidden />Open email draft</button>}
                <button className="button button-secondary" type="button" onClick={copy}><Copy size={16} aria-hidden />Copy message</button>
              </div>
              <p role="status" className="text-sm font-medium text-brand">{notice}</p>
              <button className="button text-brand" type="button" onClick={() => { setReview(false); setNotice('') }}><Pencil size={16} aria-hidden />Edit details</button>
            </div>
          ) : (
            <div className="space-y-5">
              <h3 className="text-xl font-bold">{partner ? 'Tell us about your idea' : 'Tell us about your hiring needs'}</h3>
              <p className="text-sm leading-6 text-slate-600">Use business details only. Leave out property addresses, borrower information, access codes and private files.</p>
              {fields.map(([key, label, placeholder, limit]) => (
                <label className="block text-sm font-semibold leading-6" key={key}>
                  {label} {key === 'route' && <span className="font-normal text-slate-500">(optional)</span>}
                  <input type="text" className="field mt-1.5 block text-base font-normal" placeholder={placeholder}
                    value={input[key]} required={key !== 'route'} pattern={key === 'route' ? undefined : '.*\\S.*'}
                    maxLength={limit} onChange={event => setInput({ ...input, [key]: event.target.value })} />
                </label>
              ))}
              <button className="button button-primary w-full" type="submit">Review my message <ArrowRight size={17} aria-hidden /></button>
              <p className="text-xs leading-5 text-slate-600">You choose when to send. Preparing a message won’t publish anything or authorize billing.</p>
            </div>
          )}
        </div>
        {children}
      </div>
    </form>
  )
}
