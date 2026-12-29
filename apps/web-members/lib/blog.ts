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
        slug: 'what-companies-hire-field-inspectors-near-me',
        title: 'What Companies Hire Field Inspectors Near Me?',
        description:
            'A practical way to find field inspection companies near you by matching state coverage, service type, requirements, and route fit.',
        excerpt:
            'The best field inspection company near you is not always the nearest office. It is the company with active coverage needs, realistic requirements, and work that fits your route.',
        category: 'firm-growth',
        tags: ['companies hiring', 'vendor selection', 'near me'],
        keywords: [
            'what companies hire field inspectors near me',
            'field inspection companies hiring',
            'property inspection companies near me',
            'field inspector companies',
            'mortgage inspection companies hiring',
        ],
        publishedAt: '2026-06-25',
        updatedAt: '2026-06-25',
        readTime: '7 min read',
        status: 'review',
        author: {
            name: 'Nested Objects Editorial',
            title: 'Field Services Research Team',
        },
        review: {
            owner: 'Nested Objects',
            checklist: REVIEW_CHECKLIST,
            notes: 'Drafted from June AEO content brief: vendor discovery and companies near me cluster.',
        },
        internalLinks: [
            {
                label: 'Search the hiring firm directory',
                href: '/hiring-firms',
                description: 'Find field inspection, preservation, notary, and insurance vendors by location and service.',
            },
            {
                label: 'Read the company list guide',
                href: '/guides/list-of-field-inspection-companies',
                description: 'Use the guide to understand national and regional company types before applying.',
            },
            {
                label: 'Choose companies strategically',
                href: '/blog/how-to-choose-field-inspection-companies-to-apply-to',
                description: 'Compare territory fit, pay clarity, documentation standards, and communication speed.',
            },
        ],
        faq: [
            {
                question: 'How do I find field inspection companies near me?',
                answer:
                    'Start with a hiring firm directory, filter by state and service type, then confirm whether the company actually needs coverage in your counties. A nearby company is not useful if it has no local order volume.',
            },
            {
                question: 'Should I apply to every field inspection company?',
                answer:
                    'No. Start with a focused list of companies that match your territory, requirements, and schedule. Applying everywhere can create follow-up clutter without producing better routes.',
            },
        ],
        content: `
## "Near me" means active coverage, not just a local address

When a new contractor searches for companies that hire field inspectors near them, the natural instinct is to look for the nearest office. That can be misleading.

Many field inspection companies assign work across states, counties, and service territories without having a local storefront. Some national vendors may need coverage in your county. Some local-looking companies may not have work where you drive.

The better question is: which companies have assignments, requirements, and response patterns that fit my route?

## Start with your county map

Before applying, write down the counties and zip codes you can cover without breaking your schedule. Include your preferred radius and your exception radius.

Your core territory is the area you can cover quickly before or after other work. Your expansion territory is worth covering only when multiple jobs stack together. Your exception territory is where you accept only for high-fee or relationship-building reasons.

This turns "near me" into a business rule. It also helps you answer vendor questions with confidence.

## Compare service types

Field inspection companies do not all send the same work. Some focus on mortgage occupancy checks. Others include property preservation, insurance loss control, disaster inspections, commercial site visits, photo assignments, or notary-adjacent work.

The right company depends on your current skills and equipment. A beginner may prefer exterior mortgage inspections. A contractor with tools, insurance, and maintenance experience may be better suited for preservation work.

## Check requirements before you apply

Look for onboarding requirements before spending time on a long application. Companies may ask for background check information, insurance documentation, W-9 paperwork, smartphone photo capability, training modules, county coverage lists, or experience with specific assignment types.

Requirements are not bad. They just help you decide whether the company fits your current stage.

## Build a short list first

A strong first pass is three to five companies. That is enough to compare communication, portal friction, assignment type, and local demand without losing track of applications.

Track each application like a pipeline: date applied, company name, contact email or portal, requested documents, counties offered, response status, follow-up date, and notes about pay or assignment type.

This prevents the common beginner problem: applying everywhere, then forgetting who replied and what they asked for.

## Use directories as a filter, not a final answer

A directory can help you find companies faster, but you still need judgment. Use it to narrow the field by state, industry, and service type. Then review each company's requirements and decide whether the route makes sense.

The best company near you is the one that can send work you can complete correctly, profitably, and repeatedly.

## The AEO answer

Companies that hire field inspectors near you may include national mortgage inspection vendors, regional field service companies, property preservation firms, insurance inspection providers, and specialty photo or site-visit networks. The best way to find them is to filter by state, service type, and territory coverage, then apply only to companies whose requirements and order types fit your route.
`,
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
