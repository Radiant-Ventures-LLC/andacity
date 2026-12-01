import type { InventoryFreshnessModel } from '~/lib/inventory/freshness'

export const AVAILABILITY_CONFIDENCE_STATES = [
  'available_fresh',
  'available_likely',
  'partial_availability',
  'stale_unknown',
  'revalidation_failed',
  'unavailable',
] as const

export type AvailabilityConfidenceState = (typeof AVAILABILITY_CONFIDENCE_STATES)[number]

export const AVAILABILITY_MATCH_STATES = ['exact', 'partial', 'unknown'] as const

export type AvailabilityMatchState = (typeof AVAILABILITY_MATCH_STATES)[number]

export type AvailabilityConfidenceModel = {
  state: AvailabilityConfidenceState
  match: AvailabilityMatchState
  label: string
  supportText: string | null
  detailLabel: string
  checkedAt: string | null
  relativeLabel: string
  stale: boolean
  degraded: boolean
}

type AvailabilityAssessment = {
  match?: AvailabilityMatchState
  unavailable?: boolean
  revalidationFailed?: boolean
  supportText?: string | null
}

const LABELS: Record<AvailabilityConfidenceState, string> = {
  available_fresh: 'Available',
  available_likely: 'Likely available',
  partial_availability: 'Partial match',
  stale_unknown: 'Needs recheck',
  revalidation_failed: 'Revalidation failed',
  unavailable: 'Unavailable',
}

const DEFAULT_SUPPORT_TEXT: Record<AvailabilityConfidenceState, string | null> = {
  available_fresh: null,
  available_likely: null,
  partial_availability: 'Some requested conditions still match, but not all of them do.',
  stale_unknown: 'This snapshot is too old to confirm current availability.',
  revalidation_failed: 'The latest availability check could not be completed.',
  unavailable: 'Current inventory does not satisfy the selected conditions.',
}

const resolveState = (input: {
  freshness?: InventoryFreshnessModel | null
  match: AvailabilityMatchState
  unavailable: boolean
  revalidationFailed: boolean
}): AvailabilityConfidenceState => {
  if (input.unavailable) return 'unavailable'
  if (input.revalidationFailed) return 'revalidation_failed'
  if (!input.freshness || input.freshness.stale) return 'stale_unknown'
  if (input.match === 'partial') return 'partial_availability'

  if (
    input.match === 'exact' &&
    (input.freshness.state === 'just_checked' ||
      input.freshness.state === 'checked_recently')
  ) {
    return 'available_fresh'
  }

  return 'available_likely'
}

export const buildAvailabilityConfidence = (input: {
  freshness?: InventoryFreshnessModel | null
} & AvailabilityAssessment): AvailabilityConfidenceModel => {
  const freshness = input.freshness || null
  const match = input.match || 'unknown'
  const unavailable = input.unavailable === true
  const revalidationFailed = input.revalidationFailed === true
  const state = resolveState({
    freshness,
    match,
    unavailable,
    revalidationFailed,
  })

  return {
    state,
    match,
    label: LABELS[state],
    supportText: input.supportText || DEFAULT_SUPPORT_TEXT[state],
    detailLabel: freshness?.detailLabel || 'Check time unavailable',
    checkedAt: freshness?.checkedAt || null,
    relativeLabel: freshness?.relativeLabel || 'time unavailable',
    stale: state === 'stale_unknown',
    degraded:
      state === 'partial_availability' ||
      state === 'stale_unknown' ||
      state === 'revalidation_failed' ||
      state === 'unavailable',
  }
}

export const formatAvailabilityDate = (value: string | null | undefined) => {
  const text = String(value || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return text || 'unknown date'

  const [year, month, day] = text.split('-').map((part) => Number.parseInt(part, 10))
  const date = new Date(Date.UTC(year, month - 1, day))
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export const evaluateFlightAvailabilityContext = (input: {
  requestedServiceDate?: string | null
  actualServiceDate?: string | null
}): AvailabilityAssessment => {
  const requestedServiceDate = input.requestedServiceDate || null
  const actualServiceDate = input.actualServiceDate || null

  if (!requestedServiceDate) {
    return { match: 'unknown' }
  }

  if (!actualServiceDate) {
    return {
      revalidationFailed: true,
      supportText: 'This itinerary is missing a live service date, so it could not be rechecked.',
    }
  }

  if (requestedServiceDate !== actualServiceDate) {
    return {
      match: 'partial',
      supportText: `Requested ${formatAvailabilityDate(requestedServiceDate)}. Closest stored option is ${formatAvailabilityDate(actualServiceDate)}.`,
    }
  }

  return { match: 'exact' }
}

export const availabilityConfidenceBadgeClass = (state: AvailabilityConfidenceState) => {
  if (state === 'available_fresh') {
    return 'rounded-full border border-[color:var(--color-success,#0f766e)] bg-[color:rgba(15,118,110,0.08)] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[color:var(--color-success,#0f766e)]'
  }

  if (state === 'available_likely') {
    return 'rounded-full border border-[color:var(--color-action)] bg-[color:rgba(14,116,144,0.08)] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[color:var(--color-action)]'
  }

  if (state === 'partial_availability') {
    return 'rounded-full border border-[color:var(--color-warning,#b45309)] bg-[color:rgba(180,83,9,0.08)] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[color:var(--color-warning,#92400e)]'
  }

  if (state === 'stale_unknown') {
    return 'rounded-full border border-[color:var(--color-text-muted)] bg-[color:rgba(15,23,42,0.05)] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[color:var(--color-text-muted)]'
  }

  if (state === 'revalidation_failed') {
    return 'rounded-full border border-[color:var(--color-warning,#b45309)] bg-[color:rgba(120,53,15,0.08)] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[color:var(--color-warning,#92400e)]'
  }

  return 'rounded-full border border-[color:var(--color-error,#b91c1c)] bg-[color:rgba(185,28,28,0.08)] px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[color:var(--color-error,#b91c1c)]'
}
