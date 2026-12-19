import type { Interest, Offer } from './firm-inquiry'

// The server supplies only the choices for the current inquiry to the form.
export const offers: Record<Interest, readonly Offer[]> = {
  listing: [
    {
      id: 'basic', interest: 'listing', title: 'Basic directory listing', price: 'Free',
      summary: 'A reviewed company profile with a direct application link.',
      inquiry: 'Please review our company for a free directory listing with a direct application link.',
      details: [
        'Show the work you offer and the areas you serve.',
        'Applicants go directly to your team. You review the wording before publication.',
      ],
    },
    {
      id: 'featured', interest: 'listing', title: 'Featured hiring placement', price: '$99/month',
      summary: 'An optional spot labeled Featured in relevant results, subject to availability and confirmation before billing.',
      inquiry: 'Please confirm availability for a labeled featured spot before any billing. Our team will handle applications.',
      details: [
        'A proposed way to highlight your hiring needs alongside your profile and application link.',
        'Payment never changes your rating. Your team handles applications and screening.',
      ],
    },
  ],
  coverage: [
    {
      id: 'campaign', interest: 'coverage', title: 'Targeted recruiting campaign', price: '$499 one-time',
      summary: 'One role in one agreed territory. Your team screens applicants.',
      inquiry: 'We’re interested in a single outreach campaign for one role and territory. Our team will screen responses. We’d like a closing summary and no renewal.',
      details: [
        'We prepare hiring copy and reach out to relevant field professionals.',
        'We route interested responses to your team and provide a closing summary.',
        'The campaign ends with that summary. No renewal or automatic upgrade.',
      ],
    },
    {
      id: 'monthly', interest: 'coverage', title: 'Inspector Recruitment & Management', price: '$499/month',
      summary: 'Ongoing sourcing and initial screening for gaps in an established territory or roster.',
      inquiry: 'We’d like to discuss ongoing sourcing, initial screening, consented introductions and monthly coverage reports for our existing roster.',
      details: [
        'We screen against agreed criteria and introduce candidates with their consent.',
        'You receive coverage updates and a monthly report.',
        'Optional and agreed separately. New campaigns are scoped separately.',
      ],
    },
    {
      id: 'pilot', interest: 'coverage', title: 'Managed recruiting pilot', price: '$2,000 per pilot',
      summary: 'A dedicated project to build a new roster in an agreed service area.',
      inquiry: 'We’d like to scope a dedicated project to build new coverage, including screening and a coverage report. Any monthly service would be agreed separately.',
      details: [
        'We map coverage needs, source and screen candidates, and coordinate introductions with their consent.',
        'You receive a coverage report showing remaining gaps.',
        'We agree on scope and timing up front. Monthly service is optional afterward.',
      ],
    },
  ],
  partnership: [],
}
