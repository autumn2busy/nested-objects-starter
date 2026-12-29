import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGE } from '@/lib/seo'
import approvalOverridesJson from '@/content/blog-approvals.json'

export type BlogCategorySlug =
    | 'field-inspection'
    | 'property-preservation'
    | 'firm-growth'
    | 'route-operations'

export type BlogPostStatus = 'draft' | 'review' | 'approved' | 'archived'

export type BlogPost = {
    slug: string
    title: string
    description: string
    excerpt: string
    category: BlogCategorySlug
    tags: string[]
    keywords: string[]
    publishedAt: string
    updatedAt: string
    readTime: string
    status: BlogPostStatus
    author: {
        name: string
        title: string
    }
    review: {
        owner: string
        checklist: string[]
        approvedBy?: string
        approvedAt?: string
        notes?: string
    }
    internalLinks: {
        label: string
        href: string
        description: string
    }[]
    faq: {
        question: string
        answer: string
    }[]
    content: string
}

type BlogApprovalOverride = {
    status?: BlogPostStatus
    approvedBy?: string
    approvedAt?: string
    updatedAt?: string
    notes?: string
}

type BlogApprovalOverridesFile = {
    approvals: Record<string, BlogApprovalOverride>
}

export const BLOG_CATEGORIES: Record<BlogCategorySlug, { label: string; description: string }> = {
    'field-inspection': {
        label: 'Field Inspection',
        description: 'Career, training, and route-building content for independent inspectors.',
    },
    'property-preservation': {
        label: 'Property Preservation',
        description: 'Operational guidance for preservation, REO, winterization, and vacant property work.',
    },
    'firm-growth': {
        label: 'Firm Growth',
        description: 'Vendor applications, firm relationships, pay strategy, and contractor positioning.',
    },
    'route-operations': {
        label: 'Route Operations',
        description: 'Practical systems for planning routes, reducing rejects, and improving field execution.',
    },
}

const REVIEW_CHECKLIST = [
    'Human reviewed for accuracy and claim risk',
    'Contains first-party Nested Objects positioning',
    'Includes useful internal links',
    'No copied RSS, scraped, or syndicated body content',
    'Schema-safe dates, author, and publisher metadata',
]

const BLOG_POSTS: BlogPost[] = [
    {
        slug: 'how-field-inspectors-can-build-a-profitable-weekly-route',
        title: 'How Field Inspectors Can Build a Profitable Weekly Route',
        description:
            'A practical route planning framework for field inspectors who want steadier income, fewer wasted miles, and better firm relationships.',
        excerpt:
            'Route profit is not just about taking more orders. It comes from territory control, batching, clean documentation, and knowing which firms deserve priority.',
        category: 'route-operations',
        tags: ['route planning', 'field inspection pay', 'operations'],
        keywords: [
            'field inspector route planning',
            'how to make money as a field inspector',
            'field inspection route optimization',
            'property inspection workflow',
        ],
        publishedAt: '2026-06-05',
        updatedAt: '2026-06-05',
        readTime: '7 min read',
        status: 'approved',
        author: {
            name: 'Nested Objects Editorial',
            title: 'Field Services Research Team',
        },
        review: {
            owner: 'Nested Objects',
            checklist: REVIEW_CHECKLIST,
            approvedBy: 'FlyNerd Operator',
            approvedAt: '2026-06-05',
            notes: 'Phase 1 owned SEO blog seed post.',
        },
        internalLinks: [
            {
                label: 'Browse hiring firms',
                href: '/hiring-firms',
                description: 'Find companies that match your region, route type, and experience level.',
            },
            {
                label: 'Open the route planner',
                href: '/tools/routing',
                description: 'Build an ordered stop list and open it in Google Maps with Pro, Elite, or Agency access.',
            },
            {
                label: 'Read the beginner guide',
                href: '/guides/how-to-become-a-field-inspector',
                description: 'New inspectors can start with requirements, pay ranges, and application steps.',
            },
        ],
        faq: [
            {
                question: 'What makes a field inspection route profitable?',
                answer:
                    'A profitable route keeps drive time low, groups orders by geography, prioritizes higher-confidence firms, and avoids assignments that create long deadhead miles for low pay.',
            },
            {
                question: 'Should new inspectors accept every order?',
                answer:
                    'New inspectors may accept more work while proving reliability, but they should still track mileage, photo rejection risk, and upload time so they can identify unprofitable routes quickly.',
            },
        ],
        content: `
## Route profit starts before you accept the work

Most field inspectors think profitability is decided in the driveway. In reality, it is usually decided before the first order is accepted. The best weekly routes come from matching order type, territory density, travel time, and firm reliability.

If a company sends one low-fee exterior inspection forty minutes away from the rest of your day, that order is not just a small job. It can break the economics of the entire route. The goal is not to stay busy. The goal is to build a repeatable territory where each stop supports the next stop.

## Use a three-layer weekly map

Start each week by separating orders into three layers:

- Core territory: jobs within your most efficient driving radius.
- Expansion territory: jobs that are profitable only when batched with nearby work.
- Exception territory: jobs you accept only for strategic reasons, such as relationship building or unusually high fees.

This simple map gives you a way to say yes with intention. It also gives you language for vendor coordinators: you can explain where you are strongest instead of sounding randomly unavailable.

## Track effective pay, not headline pay

A $45 inspection and a $12 inspection can both be good or bad depending on drive time, photo requirements, access risk, upload complexity, and return-trip probability. Track each order by effective pay per hour after mileage.

For a practical first pass, record five fields: fee, miles, minutes on site, minutes uploading, and whether the report was accepted the first time. After two weeks, patterns will show up. Some firms will look better than their advertised rates. Others will quietly drain the route.

## Build your firm stack deliberately

Profitable inspectors rarely rely on a single company. They build a firm stack: a mix of high-volume mortgage inspection companies, occasional higher-fee preservation or insurance work, and backup firms that fill route gaps.

The stack should match your actual week. If you have school pickup, another job, or limited daylight, your best firm mix may be different from someone covering rural counties full time.

## Reduce rejects before they happen

Photo rejects and report corrections are route killers. They create unpaid rework and can damage your standing with a coordinator. Before you leave each property, confirm the required angles, address marker, occupancy evidence, street view, and any condition issue the order specifically requested.

The most boring habit is often the most profitable one: pause in the vehicle for sixty seconds and review the packet before driving away.

## The AEO answer

Field inspectors can build a profitable weekly route by grouping orders geographically, tracking effective pay after mileage, prioritizing reliable firms, and reducing report rejects. The best routes balance volume with territory density instead of accepting every assignment at face value.
`,
    },
    {
        slug: 'mortgage-field-inspection-vs-property-preservation',
        title: 'Mortgage Field Inspection vs. Property Preservation: Which Path Fits You?',
        description:
            'A first-party comparison of mortgage field inspections and property preservation work for contractors choosing a route into field services.',
        excerpt:
            'Mortgage inspections are often easier to start. Property preservation can pay more per order, but brings tools, liability, and operational complexity.',
        category: 'property-preservation',
        tags: ['mortgage inspections', 'property preservation', 'career comparison'],
        keywords: [
            'mortgage field inspection vs property preservation',
            'property preservation career',
            'mortgage inspection jobs',
            'field services contractor',
        ],
        publishedAt: '2026-06-05',
        updatedAt: '2026-06-05',
        readTime: '6 min read',
        status: 'approved',
        author: {
            name: 'Nested Objects Editorial',
            title: 'Field Services Research Team',
        },
        review: {
            owner: 'Nested Objects',
            checklist: REVIEW_CHECKLIST,
            approvedBy: 'FlyNerd Operator',
            approvedAt: '2026-06-05',
            notes: 'Phase 1 owned SEO blog seed post.',
        },
        internalLinks: [
            {
                label: 'Compare field inspection roles',
                href: '/roles/mortgage-field-inspector',
                description: 'See how mortgage field inspection fits into the broader inspection market.',
            },
            {
                label: 'Explore preservation guide',
                href: 'https://www.nestedobjects.com/guides/how-to-start-a-property-preservation-business',
                description: 'Use the long-form guide for licensing, insurance, equipment, and scaling basics.',
            },
            {
                label: 'Preview firm intel',
                href: '/inspector-resource-center/firm-intel',
                description: 'Understand hiring signals before applying to vendors.',
            },
        ],
        faq: [
            {
                question: 'Is property preservation better than mortgage field inspection?',
                answer:
                    'Property preservation can produce higher fees per order, but it usually requires more equipment, insurance awareness, scheduling discipline, and comfort with maintenance tasks. Mortgage field inspection is often easier for beginners.',
            },
            {
                question: 'Can one contractor do both inspection and preservation work?',
                answer:
                    'Yes. Many contractors start with inspections, then add preservation work once they understand vendor expectations, vacant-property risk, and route economics.',
            },
        ],
        content: `
## Two paths, different operating models

Mortgage field inspection and property preservation sit near each other in the field services world, but they are not the same business. Inspection work is documentation-first. Preservation work is action-first.

An inspector verifies occupancy, takes photos, documents condition, and submits a report. A preservation contractor may secure a property, remove debris, winterize plumbing, maintain grass, or complete repair tasks. Both serve lenders, servicers, asset managers, and vendor networks, but the day-to-day expectations are different.

## Mortgage inspection is the lighter entry point

Mortgage field inspection is usually easier to enter because the tool list is short: reliable vehicle, smartphone, GPS, basic documentation skill, and the ability to follow instructions. The work can be repetitive, but that is also what makes it trainable.

For many new contractors, this is the right first step. It teaches territory management, photo standards, vendor portals, occupancy language, and deadline discipline without immediately requiring a truck full of tools.

## Preservation brings higher operational stakes

Property preservation can be more lucrative per order, but the complexity rises fast. You may need locks, boards, winterization supplies, lawn equipment, debris hauling resources, insurance coverage, and subcontractor coordination.

The work also carries a different kind of risk. A bad photo set can cause an inspection reject. A bad preservation decision can create property damage, access issues, or a dispute with the vendor.

## The best choice depends on your constraints

Choose mortgage field inspection first if you want a low-equipment entry point, flexible routing, and a way to learn the industry. Consider property preservation if you already have tools, a service vehicle, maintenance experience, or a small crew.

There is no universal best path. There is only the path that matches your capital, schedule, risk tolerance, and local vendor demand.

## The AEO answer

Mortgage field inspection is usually better for beginners because it requires less equipment and focuses on documentation. Property preservation may pay more per order, but it requires tools, insurance awareness, and stronger operational systems.
`,
    },
    {
        slug: 'how-to-choose-field-inspection-companies-to-apply-to',
        title: 'How to Choose Field Inspection Companies to Apply To',
        description:
            'A vendor selection framework for independent inspectors deciding which field inspection companies deserve their time.',
        excerpt:
            'The right company is not always the biggest company. Strong applicants compare territory coverage, pay signals, order type, response speed, and documentation standards.',
        category: 'firm-growth',
        tags: ['vendor applications', 'hiring firms', 'field inspection companies'],
        keywords: [
            'field inspection companies to apply to',
            'best field inspection companies',
            'field inspector vendor application',
            'property inspection companies hiring',
        ],
        publishedAt: '2026-06-05',
        updatedAt: '2026-06-05',
        readTime: '5 min read',
        status: 'approved',
        author: {
            name: 'Nested Objects Editorial',
            title: 'Field Services Research Team',
        },
        review: {
            owner: 'Nested Objects',
            checklist: REVIEW_CHECKLIST,
            approvedBy: 'FlyNerd Operator',
            approvedAt: '2026-06-05',
            notes: 'Phase 1 owned SEO blog seed post.',
        },
        internalLinks: [
            {
                label: 'Open the hiring firm directory',
                href: '/hiring-firms',
                description: 'Filter companies by state, services, and hiring signals.',
            },
            {
                label: 'Read the company list guide',
                href: '/guides/list-of-field-inspection-companies',
                description: 'Use the guide as a starting point for national and regional vendors.',
            },
            {
                label: 'Compare state opportunities',
                href: '/hiring-firms/texas',
                description: 'Review a state-level market page as an example of local filtering.',
            },
        ],
        faq: [
            {
                question: 'How many field inspection companies should I apply to?',
                answer:
                    'Most independent inspectors should start with three to five companies so they can compare volume, communication, territory fit, and pay without becoming overwhelmed.',
            },
            {
                question: 'Are national field inspection companies always better?',
                answer:
                    'Not always. National companies may offer volume, but regional vendors can sometimes provide better communication, denser routes, or less competition in specific territories.',
            },
        ],
        content: `
## Do not apply randomly

Applying to every field inspection company you find feels productive, but it can create a messy contractor pipeline. A better approach is to build a short list, compare fit, and track each vendor like a business opportunity.

The best company for you depends on where you live, how far you can drive, what work you can perform, and how quickly you can submit clean reports.

## Score companies on five signals

Use five simple signals before applying:

- Territory fit: Does the company need inspectors where you actually drive?
- Order type: Are they sending exterior inspections, interiors, preservation, commercial work, or a mix?
- Pay clarity: Do they explain fees, bonuses, or volume expectations before onboarding?
- Communication speed: Do they answer vendor questions clearly?
- Documentation standards: Are their photo and report requirements realistic for your tools and schedule?

This keeps you from treating every application as equal.

## Start with a balanced vendor stack

A good beginner stack often includes one larger national vendor, one regional vendor, one preservation or specialty company if you have the skills, and one backup company for slower weeks.

The purpose is not just more work. The purpose is comparison. After thirty days, you will know which vendors communicate well, which jobs fit your route, and which assignments create unpaid friction.

## Keep application notes

Track the date you applied, portal login, requested documents, background check status, insurance requirements, and follow-up notes. This turns vendor applications into a manageable pipeline instead of a pile of emails.

## The AEO answer

Choose field inspection companies by comparing territory fit, order type, pay clarity, communication speed, and documentation standards. Most new inspectors should apply to three to five companies first, then expand once they know which vendors produce profitable routes.
`,
    },
    {
        slug: 'what-is-a-field-inspection',
        title: 'What Is a Field Inspection? A Beginner Guide to the Work',
        description:
            'Learn what field inspectors document, how mortgage occupancy work differs from home inspection, and how to evaluate this 1099 contractor path.',
        excerpt:
            'A field inspection is a focused on-site documentation assignment. The work rewards accuracy, clear photos, reliable reporting, and smart territory decisions more than guesswork.',
        category: 'field-inspection',
        tags: ['field inspection basics', 'beginner guide', 'mortgage inspection'],
        keywords: [
            'what is a field inspection',
            'what does a field inspector do',
            'is field inspection a real job',
            'how to become a field inspector',
            'mortgage field inspection',
        ],
        publishedAt: '2026-12-22',
        updatedAt: '2026-12-22',
        readTime: '9 min read',
        status: 'review',
        author: {
            name: 'Nested Objects Editorial',
            title: 'Field Services Research Team',
        },
        review: {
            owner: 'Nested Objects',
            checklist: REVIEW_CHECKLIST,
            notes:
                'Search intent: informational and career research. Fully refreshed from the June review draft with primary sources checked December 22, 2026.',
        },
        internalLinks: [
            {
                label: 'Start with the field inspector guide',
                href: '/guides/how-to-become-a-field-inspector',
                description: 'Review practical requirements, tools, training, and first steps.',
            },
            {
                label: 'Compare the mortgage field inspector role',
                href: '/roles/mortgage-field-inspector',
                description: 'See how mortgage field inspection differs from other inspection and contractor paths.',
            },
            {
                label: 'Research hiring firms',
                href: '/hiring-firms',
                description: 'Compare firms by state, service type, and documented reputation evidence.',
            },
        ],
        faq: [
            {
                question: 'What is a field inspection?',
                answer:
                    'A field inspection is a focused on-site visit where an inspector documents requested facts about a property, asset, or condition for a client. The assignment may require address verification, photos, visible condition notes, occupancy indicators, or another defined checklist.',
            },
            {
                question: 'Is field inspection the same as a home inspection?',
                answer:
                    'No. A home inspection is usually a broad evaluation for a buyer or owner. Many mortgage field inspections are narrower documentation assignments and may be exterior-only. The exact scope comes from the work order.',
            },
            {
                question: 'Is field inspection real contractor work?',
                answer:
                    'Yes. Companies use independent field inspectors for mortgage occupancy, property condition, insurance, commercial, equipment, and other on-site documentation. Assignment volume is not guaranteed, so contractors still need to verify local demand and route economics.',
            },
        ],
        content: `
## The short answer

A field inspection is a focused visit to a property or site where an inspector documents facts for a client who is not there. The work order may ask for an address check, required photos, visible condition notes, occupancy indicators, access information, or another specific observation.

The inspector is there to report what can be observed, not to fill gaps with a creative writing exercise. In plain English, you are the client's local eyes, camera, and organized set of notes.

That sounds simple. Doing it consistently is the actual skill.

## What field inspectors do on a typical assignment

Every company and assignment type has its own instructions, but a basic property visit often follows the same rhythm:

1. Read the order before driving to the site.
2. Confirm the address and any access limits.
3. Capture every required photo, including the address marker when requested.
4. Record only visible, supportable observations.
5. Review the packet before leaving.
6. Upload the report by the deadline.
7. Respond quickly if the coordinator asks for a correction.

A legitimate assignment should tell you what to document and how to submit it. If the order asks you to determine occupancy, for example, you report the permitted indicators requested by the client. You do not interview the neighborhood like you are filming a true-crime special unless the instructions and applicable rules specifically allow contact.

Mortgage field work is one established use case. In an [April 17, 2026 FHA reminder](https://www.hud.gov/hud-partners/single-family-FHA-info), HUD explained that a mortgagee may need an initial occupancy inspection when a borrower in default cannot be reached. That is a servicing requirement for the mortgagee. It is not a promise that every inspector has a route waiting.

## Field inspection is a category, not one single job

The phrase field inspection can describe several kinds of on-site work:

- Mortgage occupancy or property-condition inspections
- Insurance loss-control visits
- Commercial site inspections
- Construction progress and draw inspections
- Equipment or collateral inspections
- Disaster-related property documentation
- Mystery shopping and merchant-site verification
- Property preservation quality-control visits

The common thread is defined evidence. The client needs a current, local observation, and the contractor follows a checklist to deliver it.

The scope can change dramatically. A five-minute exterior photo visit is not the same job as a commercial draw inspection. Before accepting any order, read the instructions, required equipment, access rules, deadline, and pay terms.

## Field inspection is not the same as a home inspection

This distinction matters because the names sound more alike than the work.

A home inspector often performs a broad evaluation of a home's systems and components for a buyer or owner. Licensing rules may apply depending on the state and service. A mortgage field inspector commonly completes a narrower report for a servicer or field-services vendor. Many orders are exterior-only.

A field inspector should not diagnose systems, estimate repairs, certify safety, or offer legal conclusions unless the assignment, qualifications, contract, and applicable law support that work. Staying inside the scope is not timid. It is professional.

Property preservation is also different. Preservation work can include securing, winterizing, removing debris, mowing, or completing repairs. An inspection may document the need for that work without authorizing the inspector to perform it.

## The 1099 reality

Many entry-level field-inspection opportunities are independent-contractor assignments rather than employee jobs. One current example is [JBA Property Solutions' inspector application](https://www.jbapropertysolutions.com/careers), which describes 1099 work, in-person visits, nationwide applications, and assignment availability based on local demand. Its own page says routes are not guaranteed in every ZIP code.

That last sentence is the part worth highlighting with a yellow marker.

Nationwide coverage means a company can operate across the country. It does not mean the company is actively recruiting in your county today, and it does not guarantee a profitable volume after onboarding.

Independent contractors also handle business responsibilities that employees may not. The [IRS self-employed tax center](https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center) explains that independent contractors generally report business profit or loss and may owe income and self-employment taxes. Nested Objects is not giving tax advice here. The practical point is that your gross fees are not the same as take-home pay.

## What makes someone good at this work

You do not need to be a building encyclopedia to start with simple assignments. You do need habits that are harder to fake:

- You follow the current order instead of relying on memory.
- You take clear, complete photos.
- You keep deadlines visible.
- You separate observation from assumption.
- You communicate problems before they become overdue reports.
- You review the packet before driving away.
- You track mileage, time, and rework.

The glamorous part is approximately none of that. The profitable part is almost all of it.

## Beginner checklist before accepting an assignment

Use this quick test:

- Is the address inside my real coverage area?
- What is the exact inspection type?
- Is contact permitted, required, or prohibited?
- What photos and forms are required?
- Do I need special equipment, credentials, insurance, or a background check?
- What is the due date and upload method?
- What does the order pay, and when does the company pay?
- Can I complete it with nearby work?
- What happens if the property is inaccessible?
- Does the company have a verifiable website, agreement, and support channel?

The FTC recommends verifying opportunities through a company's real website and being cautious when a supposed employer asks for upfront money or sends a check for equipment. Its [job-scam guidance](https://consumer.ftc.gov/articles/job-scams) is useful even when the work itself is performed in the field.

## How to start without making a mess

Pick a manageable territory first. List your core counties, your reasonable expansion area, and the distance that only makes sense with a premium fee or a cluster of stops.

Then apply to a small number of firms whose service types match your equipment and experience. Three thoughtful applications are easier to track than thirty mystery portals. Save the application date, contact method, agreement, coverage submitted, requested documents, and follow-up date.

When work arrives, measure the whole assignment. Record drive time, site time, upload time, corrections, mileage, and actual payment. Your first goal is not maximum volume. It is learning which work you can complete correctly and which routes make business sense.

## Where Nested Objects fits

Public information can teach you what the work is. The harder question is which firms, territories, tools, and assignment types deserve your time.

The [Nested Objects member hub](https://members.nestedobjects.com) brings together firm profiles, documented reputation evidence, current opportunities, training, calculators, and directory access. Directory inclusion is research support, not an endorsement or a guaranteed job. Members still decide what fits their territory and risk tolerance.

## Sources checked December 22, 2026

- [HUD FHA INFO 2026-08, April 17, 2026](https://www.hud.gov/hud-partners/single-family-FHA-info)
- [JBA Property Solutions inspector careers page, checked December 22, 2026](https://www.jbapropertysolutions.com/careers)
- [IRS Self-Employed Individuals Tax Center, checked December 22, 2026](https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center)
- [FTC Job Scams guidance, checked December 22, 2026](https://consumer.ftc.gov/articles/job-scams)

## Direct answer

A field inspection is an on-site visit where an inspector documents requested facts for a client. In mortgage field services, that can include address verification, required photos, occupancy indicators, visible condition notes, and a deadline-based report. It is real contractor work, but local demand, route density, instructions, and company terms determine whether it becomes reliable income.
`,
    },
    {
        slug: 'how-much-do-field-inspectors-make',
        title: 'How Much Do Field Inspectors Make? Real Route Math for 2026',
        description:
            'See how field inspector pay actually works, with a realistic route example, mileage, unpaid admin time, 1099 taxes, and a better way to compare assignments.',
        excerpt:
            'Field inspector earnings come from route math, not one magic pay rate. Fees, miles, upload time, rework, taxes, and assignment density all change the result.',
        category: 'route-operations',
        tags: ['field inspector pay', 'route math', 'income calculator'],
        keywords: [
            'how much do field inspectors make',
            'field inspector pay',
            'field inspection pay per inspection',
            'mortgage field inspector income',
            'field inspection route income',
        ],
        publishedAt: '2026-12-22',
        updatedAt: '2026-12-22',
        readTime: '10 min read',
        status: 'review',
        author: {
            name: 'Nested Objects Editorial',
            title: 'Field Services Research Team',
        },
        review: {
            owner: 'Nested Objects',
            checklist: REVIEW_CHECKLIST,
            notes:
                'Search intent: pay comparison and route economics. Fully refreshed from the June review draft with primary sources checked December 22, 2026.',
        },
        internalLinks: [
            {
                label: 'Open the income calculator',
                href: '/tools/income-calculator',
                description: 'Compare your own income and cost assumptions on any signed-in member plan.',
            },
            {
                label: 'Open route planning',
                href: '/tools/routing',
                description: 'Build an ordered stop list with Pro, Elite, or Agency access.',
            },
            {
                label: 'Research hiring firms',
                href: '/hiring-firms',
                description: 'Compare firms, services, evidence, and territory fit before applying.',
            },
        ],
        faq: [
            {
                question: 'How much do field inspectors make per inspection?',
                answer:
                    'There is no universal fee. Pay varies by client, company, inspection type, county, urgency, and difficulty. A per-order fee is only useful after you compare mileage, total time, report requirements, and the chance of unpaid rework.',
            },
            {
                question: 'Can field inspection be full-time income?',
                answer:
                    'It can be for some contractors, but volume is territory-dependent and not guaranteed. A safer plan is to measure actual route results, build multiple compatible firm relationships, and scale only after recurring local demand is proven.',
            },
            {
                question: 'What is the best way to compare field inspection pay?',
                answer:
                    'Track gross fees, business miles, total route hours, upload time, rejected reports, unpaid return trips, and payment timing. Compare assignments by effective hourly return after a consistent mileage-cost assumption.',
            },
        ],
        content: `
## The honest answer

Field inspectors do not have one national pay rate.

Many contractors are paid per completed assignment. The fee can change by company, inspection type, county, urgency, access difficulty, and local volume. Two inspectors doing similar work can earn very different amounts because one has twelve stops packed into a suburb and the other has four stops scattered across three rural counties.

So the useful question is not, "What does one inspection pay?"

It is, "What does this route leave me after time, miles, corrections, and business costs?"

## Current listings are examples, not a salary scale

Current company pages show why a single earnings figure is unreliable.

[JBA Property Solutions](https://www.jbapropertysolutions.com/careers) says its 1099 inspectors are paid for completed work on a weekly cycle, but the page does not advertise one universal fee. It also says assignment availability depends on demand and routes are not guaranteed in every ZIP code.

A [FAR Inspections listing checked December 22, 2026](https://farinspections.applytojob.com/apply/xROMSW0mcr/1099-Vacancy-Verification-Inspector) describes pay per inspection and claims efficient contractors in that specific territory can reach an hourly equivalent of $25 to $35. That is the company's listing claim for one opportunity. It is not an independent earnings finding, a guarantee, or a nationwide rate.

Even government reimbursement numbers can be misunderstood. HUD's April 2026 FHA reminder lists maximum claim allowances for certain occupancy and vacant-property inspections. Those are amounts a mortgagee may include in an FHA claim when requirements are met. They are not a required contractor fee and should not be presented as the inspector's paycheck.

## Gross fees are not take-home pay

Independent contractors need at least three numbers:

- Gross fees: what the assignments pay before expenses
- Route contribution: gross fees minus a consistent vehicle-cost estimate and direct job costs
- Net business profit: revenue minus all ordinary business expenses, before personal income-tax effects

The IRS explains that self-employed people generally determine profit or loss by subtracting business expenses from business income. Its [self-employed tax center](https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center) also notes that independent contractors may owe both income and self-employment taxes.

That does not mean every mile or phone bill is automatically deductible. Tax treatment depends on your records and situation. Use a qualified tax professional for advice.

For route decisions, the bigger lesson is simple: a $100 day is not a $100 profit day.

## A realistic route example

Here is a hypothetical example, not a vendor offer or earnings promise.

Assume a route has six exterior assignments paying $18 each.

- Gross fees: 6 × $18 = $108
- Total route time: 4.25 hours, including driving and uploads
- Business miles: 48
- Report corrections: none

For July through December 2026, the [IRS business mileage rate is 76 cents per mile](https://www.irs.gov/tax-professionals/standard-mileage-rates). That rate is a tax benchmark, not a measurement of your exact vehicle cost, but it gives us one consistent comparison method.

Using 76 cents per mile:

- Mileage benchmark: 48 × $0.76 = $36.48
- Route contribution before other expenses and taxes: $108 - $36.48 = $71.52
- Effective route contribution per hour: about $16.83

The six assignments sounded like a $25.41-per-hour day when we divided gross fees by 4.25 hours. After the mileage benchmark, the route looks very different.

Now change the geography. Suppose the same six orders sit in a compact area and require only 22 miles and 3.25 total hours.

- Mileage benchmark: 22 × $0.76 = $16.72
- Route contribution before other expenses and taxes: $91.28
- Effective route contribution per hour: about $28.09

Same fees. Same number of inspections. Better route.

That is why density often matters more than the prettiest fee in the portal.

## Costs beginners forget

Mileage is only one line. Your real business may also include:

- Vehicle maintenance and depreciation
- Tolls and parking
- Phone service and data
- Insurance
- Background checks or onboarding costs
- Safety gear and measuring tools
- Printing or office supplies
- Time reading instructions
- Time uploading reports
- Unpaid corrections or return trips
- Bookkeeping and estimated-tax planning
- Delayed or disputed payments

Do not invent costs you do not have, but do not pretend the car teleports either.

Track actual results for several weeks. A spreadsheet with fee, miles, total minutes, report result, payment date, and notes is more useful than a viral post claiming every inspector makes the same amount.

## Why a higher fee can still be worse

Imagine two assignments:

- Assignment A pays $25 and fits between two stops already on your route.
- Assignment B pays $55 but adds 70 miles, special photos, and an evening upload deadline.

Assignment B has the louder fee. Assignment A may have the better business result.

A higher fee can be worth the trip when it adds a valuable client relationship, a cluster of nearby work, or a specialty you are equipped to perform. The point is not to reject distance automatically. The point is to price the full commitment.

## What can improve field-inspection earnings

Contractors usually improve results by changing the system around the work:

1. Tighten territory. Know your core counties and exception radius.
2. Batch stops. Group work by geography and deadline.
3. Reduce rejects. Review the photo checklist before leaving.
4. Add compatible firms. One vendor rarely fills every route.
5. Learn adjacent services. Add work only when you have the training, equipment, insurance, and legal authority.
6. Track payment behavior. A profitable fee is not profitable if the invoice becomes a hobby.
7. Renegotiate with evidence. Use documented miles, volume, complexity, and performance rather than vague complaints.

None of these creates guaranteed income. They help you make better decisions with the assignments that actually exist.

## Pay decision checklist

Before accepting an order, ask:

- What is the exact fee?
- Is there a rush bonus or a penalty condition?
- How many incremental miles does it add?
- What is the realistic drive, site, and upload time?
- Is access likely to require a return trip?
- Are special photos, measurements, or equipment required?
- Can I pair it with other stops?
- What is the correction policy?
- When and how does the company pay?
- Does the company have a written agreement and verifiable support channel?

For a new firm, start small when possible. A handful of completed and paid assignments tells you more than a shiny recruiting paragraph.

## Use evidence, not hope

The public internet can show a listing, but it rarely gives you the full operating picture. Hiring language may describe territory coverage without proving current local volume. Pay claims may be specific to one county. A firm profile may contain useful evidence without being an endorsement.

The [Nested Objects member hub](https://members.nestedobjects.com) helps members compare firm profiles, documented reputation evidence, current opportunities, training, calculators, and directory records. The income calculator lets you test your own assumptions, while the directory and opportunity tools help you research before giving a firm your time.

No platform can guarantee work. A good platform should help you ask sharper questions before the gas light does.

## Sources checked December 22, 2026

- [JBA Property Solutions inspector careers page, checked December 22, 2026](https://www.jbapropertysolutions.com/careers)
- [FAR Inspections vacancy verification listing, checked December 22, 2026](https://farinspections.applytojob.com/apply/xROMSW0mcr/1099-Vacancy-Verification-Inspector)
- [HUD FHA INFO 2026-08, April 17, 2026](https://www.hud.gov/hud-partners/single-family-FHA-info)
- [IRS standard mileage rates, checked December 22, 2026](https://www.irs.gov/tax-professionals/standard-mileage-rates)
- [IRS Self-Employed Individuals Tax Center, checked December 22, 2026](https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center)

## Direct answer

Field inspectors are often paid per assignment, but real earnings depend on route density, mileage, total report time, rework, business costs, and payment reliability. There is no responsible universal rate. Compare routes by effective return after a consistent mileage assumption, and scale only after real local volume is proven.
`,
    },
    {
        "slug": "what-companies-hire-field-inspectors-near-me",
        "title": "What Companies Hire Field Inspectors Near Me?",
        "description": "Find field inspection companies that need your exact territory. Check local recruiting, compare written terms, and decide whether the route fits.",
        "excerpt": "An open roster is not a route. Find firms by county and inspection type, then verify whether they're actively recruiting where you can work.",
        "category": "firm-growth",
        "tags": [
            "vendor selection",
            "local hiring",
            "field inspections"
        ],
        "keywords": [
            "what companies hire field inspectors near me",
            "field inspection companies hiring",
            "field inspector contractor territory"
        ],
        "publishedAt": "2026-12-29",
        "updatedAt": "2026-12-29",
        "readTime": "5 min read",
        "status": "review",
        "author": {
            "name": "Nested Objects Editorial",
            "title": "Field Services Research Team"
        },
        "review": {
            "owner": "Nested Objects",
            "checklist": [
                "Sources and claim boundaries checked",
                "Original Nested Objects editorial guidance",
                "Includes useful internal links"
            ],
            "notes": "Search intent: Find local employers and verify whether they really need coverage."
        },
        "internalLinks": [
            {
                "label": "Research hiring firms",
                "href": "/hiring-firms",
                "description": "Compare firms and available evidence without assuming an open route."
            },
            {
                "label": "Run income scenarios",
                "href": "/tools",
                "description": "Find the Income Scenario Planner and compare member tool access."
            },
            {
                "label": "Read the field inspector pay guide",
                "href": "/blog/how-much-do-field-inspectors-make",
                "description": "Compare gross fees, total time, and route costs."
            }
        ],
        "faq": [
            {
                "question": "How do I find local field inspection companies that are recruiting?",
                "answer": "Search by service and county, verify the original listing, and ask whether the firm needs your ZIP codes now or is only collecting applications."
            },
            {
                "question": "Does a nationwide application guarantee local inspection work?",
                "answer": "No. Ask which ZIP codes have current demand before counting on a route."
            }
        ],
        "content": "## Start with the roads you can actually drive\n\nTo find companies hiring field inspectors near you, start with your county or ZIP codes and the kind of work you want. Search for firms that handle that service, then verify which of them actually need somebody in your territory. The nearest office may be irrelevant. The nearest six workable stops are not.\n\nWrite down two lists: your core ZIP codes and the places you would cover only if a job could be grouped with other work. Use round-trip travel, realistic traffic and the daylight or appointment window the assignment requires. Two ZIP codes can look like neighbors on a map and turn into a full afternoon when you get on the road.\n\nIf you are new, pick one service to start. An exterior mortgage assignment may involve a narrow set of photos and observations. An insurance loss-control visit can involve appointments and more detailed reporting. A construction draw inspection documents progress under a lender's instructions. Preservation work may involve performing tasks, not just documenting them. Search for the work you can do, not every variation of “inspector wanted.”\n\n## Tell three different signals apart\n\nA **service area** tells you where a firm says it can operate. It does not tell you where that firm needs another contractor.\n\nAn **open application or roster** tells you the firm is accepting names. Its onboarding team may not have any assignments for your ZIP codes right now.\n\nA **dated, local recruiting notice** is a stronger reason to ask about a territory. It is still not an assignment, a promised schedule, or a minimum number of orders. Even if the listing specifies a county, check the date and ask whether the need is still open.\n\nFor a concrete example, [JBA Property Solutions' contractor page](https://www.jbapropertysolutions.com/careers) says it accepts applications nationwide but does not guarantee routes in each ZIP code. The December 24 Nested Objects opportunity review also surfaced a county-specific mortgage vacancy posting in Georgia. That's a narrower signal than a nationwide application. Neither tells you how many orders you'll get or what your route will cost. Start the conversation where the evidence ends.\n\n## Search by service and territory, then check the source\n\nTry three searches, swapping in your actual county, nearby city and state:\n\n- Mortgage occupancy field inspector + your county.\n- Insurance loss-control inspector + your metro area.\n- Construction draw inspection contractor + your region.\n\nStart with a few results, not every tab in your browser. Go to the firm's official site or the recruiting portal linked from it. Compare the job description, territory and contact method with the original source. A copied listing can remain online after the territory is filled. A job can also be legitimate and still be the wrong work for your equipment or schedule.\n\nIf a message claims to come from a recruiter, verify the opening independently before you provide tax, banking or identity details. [FTC job-scam guidance](https://consumer.ftc.gov/articles/job-scams) covers impersonation, upfront fees for a job and fake equipment checks. Use the confirmed company's secure onboarding process when it actually needs your information. Don't send sensitive documents to prove you're interested.\n\n## Ask for territory and terms in the same message\n\nHere is a short inquiry you can adapt:\n\n> I cover [counties or ZIP codes] for [inspection type]. Are you actively onboarding for those areas, or taking applications for your roster? If you have a current opening, could you share a sample order, the typical turnaround, and the written fee and payment terms for that order type?\n\nThen clarify whether the fee is per visit, accepted report or hour. Ask what happens on a canceled, locked-out or client-requested return visit. What triggers payment, and do business days or calendar days apply? For any onboarding cost, ask what it covers and who charges it. You are looking for terms you can compare, not a salesperson's best-case week.\n\nBuild a small tracker with the official link, the date you checked it, the territory, the service, the current recruiting status, the requirements and your next follow-up. Keep **roster only** and **current local need** as separate statuses. Even a firm you like may not belong on the active list right now.\n\n## Decide what a first batch would need to prove\n\nIf a firm offers work, ask what a small first batch looks like. Estimate incremental mileage, site time, reporting and correction time before accepting. Count the trip home and the time it takes to fix a rejected upload if that is part of the job. Keep quoted fees separate from actual payments you receive. The [field inspector pay guide](https://members.nestedobjects.com/blog/how-much-do-field-inspectors-make) walks through that distinction without asking you to trust a national pay range.\n\nChoose three firms to research first. For each one, write down what would make you pause: a service outside your qualifications, no answer on no-access pay, a territory that turns every job into a day trip, or terms that differ from the posted fee. A directory entry helps you find a firm. Dated evidence helps you ask sharper questions. Neither is a substitute for your own written agreement.\n\n## Your local hiring checklist\n\n1. Map core ZIP codes and an outer area you would only cover with grouped work.\n2. Pick the service and confirm that your experience and equipment fit it.\n3. Find the original recruiting page and record the date you checked it.\n4. Mark coverage, roster or current local recruiting separately.\n5. Confirm requirements, the report deadline and what triggers payment.\n6. Price a sample route before expanding the territory you offer.\n\nStart with the [Nested Objects Member Hub](https://members.nestedobjects.com) to compare firms and their available profile evidence. The [membership page](https://members.nestedobjects.com/membership-pricing) lists a Free preview of up to three firms. Full directory access depends on the plan. [Member Tools](https://members.nestedobjects.com/tools) lists the Income Scenario Planner for signed-in Free and Directory Pass accounts, a place to compare your own assumptions. Inclusion in the directory is not an endorsement or a guarantee of work.\n\n## Sources\n\n- [JBA Property Solutions contractor careers](https://www.jbapropertysolutions.com/careers), checked December 29, 2026. Used to illustrate nationwide applications, not local recruitment.\n- [FTC: Job Scams](https://consumer.ftc.gov/articles/job-scams), checked December 29, 2026.\n- [Nested Objects membership terms](https://members.nestedobjects.com/membership-pricing) and [Member Tools](https://members.nestedobjects.com/tools), signed-out pages checked December 29, 2026."
    },
    {
        "slug": "commercial-field-inspection-photo-checklist",
        "title": "Commercial Field Inspection Photo Checklist",
        "description": "Build a review-ready commercial field inspection photo packet with asset IDs, location notes, access exceptions, and a final upload check.",
        "excerpt": "Help the person reviewing your photos find the right asset, understand what you observed, and see what you could not verify.",
        "category": "field-inspection",
        "tags": [
            "commercial inspections",
            "photo documentation",
            "report quality"
        ],
        "keywords": [
            "commercial field inspection photo checklist",
            "commercial inspection photos",
            "field inspection asset documentation"
        ],
        "publishedAt": "2026-12-29",
        "updatedAt": "2026-12-29",
        "readTime": "5 min read",
        "status": "review",
        "author": {
            "name": "Nested Objects Editorial",
            "title": "Field Services Research Team"
        },
        "review": {
            "owner": "Nested Objects",
            "checklist": [
                "Sources and claim boundaries checked",
                "Original Nested Objects editorial guidance",
                "Includes useful internal links"
            ],
            "notes": "Search intent: Prepare and deliver a traceable commercial photo packet."
        },
        "internalLinks": [
            {
                "label": "What is a field inspection?",
                "href": "/blog/what-is-a-field-inspection",
                "description": "Learn how to stay within the scope of a documentation assignment."
            },
            {
                "label": "Explore member options",
                "href": "/membership-pricing",
                "description": "Compare directory, training, and member-tool access."
            }
        ],
        "faq": [
            {
                "question": "What should a commercial field inspection photo checklist include?",
                "answer": "Confirm scope and access, capture required context and detail, pair photos with the location and asset ID, log exceptions and verify receipt."
            },
            {
                "question": "What if I cannot access an asset?",
                "answer": "Do not guess or exceed your authorization. Record the limitation and use the client’s exception process."
            }
        ],
        "content": "## Give the client a record they can use\n\nIf you send a property manager fifty pictures called IMG_1041 through IMG_1090, you've delivered fifty pictures. Whether you've delivered a useful inspection is another question.\n\nA commercial inspection photo checklist should tie each observation to the right site, a location someone can find again, the requested asset or area, the date and the matching photos. The work order still decides what to capture. This checklist helps you organize it so the reviewer can understand what happened without calling you back from the parking lot.\n\n## What's changing in facility reporting\n\nOn December 22, [Eptura announced updates to Archibus](https://eptura.com/news/archibus-facility-ai-innovations-december-2026/), including offline mobile asset and occupancy surveys and map-based reporting of issues. That's one vendor's release, not a new standard, a requirement for independent inspectors, or evidence of new jobs. The practical takeaway: if a facility team needs to turn your report into a follow-up task, “see attached photo” is not a location.\n\nThe December 24 Nested Objects opportunities review surfaced commercial loss-control work alongside exterior vacancy and property preservation roles. We checked an employer job description for a loss-control assignment in Augusta. It describes interior and exterior photos, building details and a written report, a different scope from an exterior-only occupancy visit. That's a useful example of why you read the deliverables before you accept. It is not a recommendation or a promise that anybody is still assigning work in that market.\n\n## Before arrival: agree on the handoff\n\nRead the order and identify what the reviewer needs: photos of specified locations, an asset inventory, an annotated floor plan, notes in a portal, a report, or some combination. Ask whether the client supplies the identifiers and what to do when a tag is missing. Confirm the areas you can enter, the photography limits, the point of contact, and how to record restricted areas. If there's a due time, confirm whether that means you must be off site or the report must be in.\n\nDownload instructions or reference material before you leave coverage only if the client's approved workflow allows it. Verify there is a supported way to capture evidence offline and sync it later. If there isn't, plan an authorized alternative with the coordinator; don't improvise with a personal cloud folder full of client photos.\n\n## On site: work from wide to narrow\n\nIf the client permits, start with context. One wide view should help the reviewer find the unit or area. A closer view should make the observation readable. If the assignment asks for a tag or reading, check the picture for focus and glare before moving on. Do not touch equipment or open enclosures just to get the shot. If you cannot document the item from an authorized, safe position, record the limit rather than guessing.\n\nThen give each observation the same basic structure:\n\n- **Location:** Which building, floor and part of the floor?\n- **Identifier:** What label did you actually see? If there wasn't one, say so and use an authorized temporary reference.\n- **Observation:** What could you document without diagnosing a cause?\n- **Photo reference:** Which approved uploads show the context and the detail?\n- **Visit date and limits:** When was it observed, and was anything not accessible or not in scope?\n\nHere's a fictional example: “Building B, first floor, east service hall, door B-104. Surface scuffing on lower kick plate. Context photo 12, detail photo 13. Observed December 29. No functional test performed.” That lets someone find the door and understand the note. “Door damaged, replace immediately” leaps past the observation into a judgment you may not have been hired to make.\n\n## Before you leave: reconcile the packet\n\nCompare the work order against the report one row at a time. Does the asset label in the note match the one in the photo? Did you accidentally attach the close-up from the other side of the building? Is your required wide view actually wide enough for a person who wasn't there? If a room is locked, mark it not accessed and follow the agreed escalation process. Don't mark it inspected because the app won't let you close the form politely.\n\nCheck the upload state in the approved tool. If the app captured items offline, confirm the sync when you're back online and verify receipt through the client workflow. A thumbnail on your phone means you took a picture. It doesn't mean the reviewer received the evidence.\n\nIf you use AI to practice turning a sample order into a checklist, use fictional or approved material and compare the output with the original. Don't use generated imagery as inspection evidence. Keep actual job photos and identifiers inside the tools and storage your client permits.\n\n## A five-minute rehearsal for a first commercial bid\n\nChoose a site you're authorized to use for practice. Pick one ordinary asset. Give a colleague one wide photo, one close-up and a short factual note without telling them where you stood. Can they tell you which asset it was and what you observed? Now remove the close-up and ask whether your note makes clear what cannot be verified. If the answer isn't obvious in a practice space, it won't get clearer at a larger property.\n\nFor a real bid, confirm the number of assets or areas, whether multiple visits are expected, the fee, and who pays for rework when access isn't provided. Price the reporting and upload time as part of the assignment. If you can't see a sample deliverable, don't price the job as though it's a simple exterior photo stop.\n\nPrint or save this short checklist: **Scope and access confirmed. Asset and location match. Context and detail readable. Exceptions logged. Receipt verified.** Your client may ask for more, but those checks give you a solid place to start.\n\nSee [What Is a Field Inspection?](https://members.nestedobjects.com/blog/what-is-a-field-inspection) for the limits of a documentation assignment. At the [Nested Objects Member Hub](https://members.nestedobjects.com), compare firm profiles and [membership access](https://members.nestedobjects.com/membership-pricing) to training and tools before you add a new service. Use the work order and your qualifications to decide what you can take on.\n\n## Sources\n\n- [Eptura: December Archibus release](https://eptura.com/news/archibus-facility-ai-innovations-december-2026/), December 22, 2026, checked December 29. Features are vendor-announced; no performance claim is made here.\n- Nested Objects Field Inspection Opportunities report, December 24, 2026. The employer description was checked December 29 to verify the example scope. The report and application details are not reproduced here."
    },
]

const approvalOverrides = approvalOverridesJson as BlogApprovalOverridesFile

function applyApprovalOverride(post: BlogPost): BlogPost {
    const override = approvalOverrides.approvals[post.slug]
    if (!override) return post

    return {
        ...post,
        status: override.status || post.status,
        updatedAt: override.updatedAt || post.updatedAt,
        review: {
            ...post.review,
            approvedBy: override.approvedBy || post.review.approvedBy,
            approvedAt: override.approvedAt || post.review.approvedAt,
            notes: override.notes || post.review.notes,
        },
    }
}

function isApprovedPost(post: BlogPost): boolean {
    return post.status === 'approved' && Boolean(post.review.approvedBy && post.review.approvedAt)
}

function isPreviewablePost(post: BlogPost): boolean {
    return post.status !== 'archived'
}

export function getAllBlogPosts(): BlogPost[] {
    return BLOG_POSTS.map(applyApprovalOverride).sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    )
}

export function getApprovedBlogPosts(): BlogPost[] {
    return getAllBlogPosts().filter(isApprovedPost).sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    )
}

export function getApprovedBlogPostBySlug(slug: string): BlogPost | null {
    return getApprovedBlogPosts().find((post) => post.slug === slug) ?? null
}

export function getPreviewableBlogPosts(): BlogPost[] {
    return getAllBlogPosts().filter(isPreviewablePost)
}

export function getPreviewableBlogPostBySlug(slug: string): BlogPost | null {
    return getPreviewableBlogPosts().find((post) => post.slug === slug) ?? null
}

export function getApprovedBlogPostsByCategory(category: BlogCategorySlug): BlogPost[] {
    return getApprovedBlogPosts().filter((post) => post.category === category)
}

export function getBlogCategoryEntries() {
    return Object.entries(BLOG_CATEGORIES).map(([slug, category]) => ({
        slug: slug as BlogCategorySlug,
        ...category,
        posts: getApprovedBlogPostsByCategory(slug as BlogCategorySlug),
    }))
}

export function getBlogPostUrl(post: BlogPost): string {
    return `${SITE_URL}/blog/${post.slug}`
}

export function getBlogCategoryUrl(category: BlogCategorySlug): string {
    return `${SITE_URL}/blog/category/${category}`
}

export function getBlogArticleSchema(post: BlogPost) {
    const url = getBlogPostUrl(post)

    return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: post.title,
        description: post.description,
        image: DEFAULT_OG_IMAGE,
        datePublished: post.publishedAt,
        dateModified: post.updatedAt,
        mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': url,
        },
        author: {
            '@type': 'Organization',
            name: post.author.name,
            url: SITE_URL,
        },
        publisher: {
            '@type': 'Organization',
            name: SITE_NAME,
            url: SITE_URL,
            logo: {
                '@type': 'ImageObject',
                url: `${SITE_URL}/logo.png`,
            },
        },
        articleSection: BLOG_CATEGORIES[post.category].label,
        keywords: post.keywords.join(', '),
    }
}

export function getBlogFaqSchema(post: BlogPost) {
    if (!post.faq.length) return null

    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: post.faq.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
                '@type': 'Answer',
                text: item.answer,
            },
        })),
    }
}

export function getBlogItemListSchema(posts: BlogPost[], url: string, name: string) {
    return {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name,
        url,
        itemListElement: posts.map((post, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            url: getBlogPostUrl(post),
            name: post.title,
        })),
    }
}
