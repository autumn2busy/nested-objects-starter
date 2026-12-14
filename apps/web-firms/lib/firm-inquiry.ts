export const inquiryInbox = 'info@nestedobjects.com'

export const services = {
  listing: {
    title: 'Request a firm listing',
    detail: 'Give field professionals a clear description of your work and a direct way to apply.',
    example: 'REO inspections and property preservation',
    next: 'We review the company and application route, then confirm what you approve for publication. A request alone does not publish a listing.',
    route: 'Where should people apply?',
  },
  coverage: {
    title: 'Discuss recruiting help',
    detail: 'Start with a coverage gap. Discuss a pilot for one territory, role and set of requirements.',
    example: 'Occupancy checks, 15 visits a week, photo reports required',
    next: 'We discuss coverage, qualifications, pay terms and how to introduce interested candidates. Your team approves contractors and assigns work.',
    route: 'How should candidates reach your team?',
  },
  partnership: {
    title: 'Explore a partnership',
    detail: 'Plan a product walkthrough, training resource or field program for the people you want to reach.',
    example: 'A hands-on walkthrough of a property capture tool',
    next: 'We compare audiences and agree on a first activity, who supplies the materials and how to measure interest.',
    route: 'What resource should we review?',
  },
}

export type Interest = keyof typeof services
export function getInterest(value: unknown): Interest {
  return value === 'coverage' || value === 'partnership' ? value : 'listing'
}

export type Inquiry = { company: string; scope: string; area: string; route: string }
export function requestText(interest: Interest, input: Inquiry) {
  const fields = [input.company, input.scope, input.area, input.route].map(value => value.trim().replace(/\s+/g, ' '))
  const [company, scope, area, route] = fields
  if (!company || !scope || !area) return ''
  const partner = interest === 'partnership'
  return [
    'Hello Nested Objects,', '', services[interest].title,
    'Company or website: ' + company,
    (partner ? 'Proposed collaboration: ' : 'Work needed: ') + scope,
    (partner ? 'Audience: ' : 'Priority territory: ') + area,
    ...(route ? [(partner ? 'Resource: ' : 'Application route: ') + route] : []),
    '', 'Please reply to this message with next steps. Please check with me before sharing any details publicly.',
  ].join('\n')
}

// Only the reviewed body is variable. No recipients or headers come from form values.
export function emailDraft(interest: Interest, body: string) {
  if (!body) return null
  // A text field may end mid-emoji at a browser length limit. Keep manual copy available.
  if (/[\uD800-\uDFFF]/.test(body.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''))) return null
  const uri = 'mailto:' + inquiryInbox + '?subject=' + encodeURIComponent(services[interest].title)
    + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'))
  return uri.length <= 1800 ? uri : null
}
