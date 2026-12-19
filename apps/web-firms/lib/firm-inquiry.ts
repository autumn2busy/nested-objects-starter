export const inquiryInbox = 'info@nestedobjects.com'

export const services = {
  listing: {
    title: 'List Your Company',
    detail: 'Help field professionals find your company and apply directly. Neither listing includes active sourcing.',
    example: 'REO inspections and property preservation',
    next: 'We review the company and application route, then confirm what you approve for publication. A request alone does not publish a listing.',
    route: 'Where should people apply?',
  },
  coverage: {
    title: 'Recruit Field Professionals',
    detail: 'Choose a focused search, ongoing recruiting for an existing roster, or a dedicated pilot to build new coverage.',
    example: 'Occupancy checks, 15 visits a week, photo reports required',
    next: 'We confirm the role, territory, qualifications and payment terms with you. Your firm decides whom to hire, assigns the work and pays contractors directly. We can’t guarantee responses, hires or coverage.',
    route: 'How should candidates reach your team?',
  },
  partnership: {
    title: 'Partner With Us',
    detail: 'Bring a product demo, training session or joint field program to the professionals you want to reach.',
    example: 'A hands-on walkthrough of a property capture tool',
    next: 'We review your audience and goals, then discuss the format, timing and terms privately with your team.',
    route: 'What resource should we review?',
  },
}

export type Interest = keyof typeof services
export type Offer = {
  id: string
  interest: Exclude<Interest, 'partnership'>
  title: string
  price: string
  summary: string
  inquiry: string
  details: readonly string[]
}

export function inquiryTitle(interest: Interest, offer?: Offer) {
  const title = services[interest].title
  if (interest === 'partnership' || offer?.interest !== interest) return title
  return title + ' — ' + offer.title + ' (' + offer.price + ')'
}
export function getInterest(value: unknown): Interest {
  return value === 'coverage' || value === 'partnership' ? value : 'listing'
}

export type Inquiry = { company: string; scope: string; area: string; route: string }
export function requestText(interest: Interest, input: Inquiry, offer?: Offer) {
  const fields = [input.company, input.scope, input.area, input.route].map(value => value.trim().replace(/\s+/g, ' '))
  const [company, scope, area, route] = fields
  if (!company || !scope || !area) return ''
  const partner = interest === 'partnership'
  return [
    'Hello Nested Objects,', '', inquiryTitle(interest, offer),
    ...(partner ? ['I’d like to discuss a collaboration and its terms privately.'] :
      offer?.interest === interest ? [offer.inquiry, 'This inquiry does not authorize work or billing.'] : []),
    'Company or website: ' + company,
    (partner ? 'Proposed collaboration: ' : 'Work needed: ') + scope,
    (partner ? 'Audience: ' : 'Priority territory: ') + area,
    ...(route ? [(partner ? 'Resource: ' : 'Application route: ') + route] : []),
    '', 'Please reply to this message with next steps. Please check with me before sharing any details publicly.',
  ].join('\n')
}

// Only the reviewed body is variable. No recipients or headers come from form values.
export function emailDraft(interest: Interest, body: string, offer?: Offer) {
  if (!body) return null
  // A text field may end mid-emoji at a browser length limit. Keep manual copy available.
  if (/[\uD800-\uDFFF]/.test(body.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''))) return null
  const uri = 'mailto:' + inquiryInbox + '?subject=' + encodeURIComponent(inquiryTitle(interest, offer))
    + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'))
  return uri.length <= 1800 ? uri : null
}
