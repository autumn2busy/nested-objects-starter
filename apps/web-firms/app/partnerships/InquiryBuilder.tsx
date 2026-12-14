'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Copy, Mail, Pencil } from 'lucide-react'
import { emailDraft, inquiryInbox, requestText, services, type Inquiry, type Interest } from '../../lib/firm-inquiry'

const blank: Inquiry = { company: '', scope: '', area: '', route: '' }

export function InquiryBuilder({ interest }: { interest: Interest }) {
  const [input, setInput] = useState(blank)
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
  const body = requestText(interest, input)
  const uri = emailDraft(interest, body)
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
    <div className="b2b-card min-w-0 p-5 sm:p-8">
      <p className="eyebrow text-brand">{review ? '02 / Review' : '01 / Your request'}</p>
      <h2 ref={heading} tabIndex={-1} className="mt-3 scroll-mt-12 text-2xl font-bold tracking-tight">{review ? 'Review your message' : svc.title}</h2>
      {review ? (
        <div className="mt-5 space-y-4">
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
        <form className="mt-5 space-y-5" onSubmit={event => { event.preventDefault(); if (body) setReview(true) }}>
          <p className="text-sm leading-6 text-slate-600">Use business details only. Leave out property addresses, borrower information, access codes and private files.</p>
          {fields.map(([key, label, placeholder, limit]) => (
            <label className="block text-sm font-semibold leading-6" key={key}>
              {label} {key === 'route' && <span className="font-normal text-slate-500">(optional)</span>}
              <input type="text" className="field mt-1.5 block font-normal" placeholder={placeholder}
                value={input[key]} required={key !== 'route'} pattern={key === 'route' ? undefined : '.*\\S.*'}
                maxLength={limit} onChange={event => setInput({ ...input, [key]: event.target.value })} />
            </label>
          ))}
          <button className="button button-primary w-full" type="submit">Review my message <ArrowRight size={17} aria-hidden /></button>
          <p className="text-xs leading-5 text-slate-600">You choose when to send. The site won’t submit a posting, open an account or charge you.</p>
        </form>
      )}
    </div>
  )
}
