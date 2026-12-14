import { AlertTriangle, Info, ThumbsUp } from 'lucide-react'
import { formatFirmEvidenceDate, normalizeFirmRecommendation } from '@/lib/firm-evidence'

export type FirmRecommendationProps = {
  status?: unknown
  note?: unknown
  reviewedAt?: unknown
  compact?: boolean
  className?: string
}

export function FirmRecommendation({ status, note, reviewedAt, compact = false, className = '' }: FirmRecommendationProps) {
  const recommendation = normalizeFirmRecommendation({ status, note, reviewedAt })
  const presentation = recommendation.status === 'not_recommended'
    ? { label: 'Not recommended by Nested Objects', Icon: AlertTriangle, color: 'border-amber-300 bg-amber-50 text-amber-950' }
    : recommendation.status === 'recommended'
      ? { label: 'Recommended by Nested Objects', Icon: ThumbsUp, color: 'border-emerald-200 bg-emerald-50 text-emerald-900' }
      : { label: 'Recommendation not yet reviewed', Icon: Info, color: 'border-slate-200 bg-slate-50 text-slate-700' }
  const { Icon } = presentation
  const badge = (
    <span className={`inline-flex max-w-full items-start gap-2 rounded-md border px-3 py-2 text-xs font-semibold leading-5 ${presentation.color}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{presentation.label}</span>
    </span>
  )

  if (compact) return <span className={className} aria-label="Nested Objects editorial recommendation">{badge}</span>

  return (
    <div className={`min-w-0 ${className}`} aria-label="Nested Objects editorial recommendation">
      {badge}
      {recommendation.note && (
        <p className="mt-2 max-w-3xl whitespace-pre-line break-words text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">
          {recommendation.note}
        </p>
      )}
      {recommendation.reviewedAt && (
        <p className="mt-1 text-xs text-slate-500">
          Recommendation reviewed <time dateTime={recommendation.reviewedAt}>{formatFirmEvidenceDate(recommendation.reviewedAt)}</time>
        </p>
      )}
    </div>
  )
}
