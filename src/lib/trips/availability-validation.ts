import type {
  TripItemType,
  TripItemValidityStatus,
  TripPriceDriftStatus,
  TripValidationIssue,
} from '~/types/trips/trip'

const TRIP_INTELLIGENCE_METADATA_KEY = 'trip_intelligence'
const AVAILABILITY_CACHE_KEY = 'availability'

export const TRIP_AVAILABILITY_VALIDITY_WINDOW_MS = 1000 * 60 * 60 * 6

type CoreTripItemValidityStatus = Exclude<TripItemValidityStatus, 'price_only_changed'>

type StoredTripItemAvailabilityCache = {
  checkedAt: string
  expiresAt: string
  status: CoreTripItemValidityStatus
  issues: TripValidationIssue[]
}

type TripItemAvailabilityBaseInput = {
  itemId: number
  itemType: TripItemType
  title: string
  startDate: string | null
  endDate: string | null
}

export type FlightAvailabilityValidationInput = TripItemAvailabilityBaseInput & {
  itemType: 'flight'
  inventoryExists: boolean
  serviceDate: string | null
  seatsRemaining: number | null
}

export type TripItemAvailabilityValidationInput = FlightAvailabilityValidationInput

export type TripItemAvailabilityValidationResult = {
  checkedAt: string
  expiresAt: string
  status: CoreTripItemValidityStatus
  issues: TripValidationIssue[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const toIsoDate = (value: unknown) => {
  const text = String(value || '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null
}

const toIsoTimestamp = (value: unknown) => {
  const date = new Date(String(value || ''))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const toInteger = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.round(parsed) : null
}

const toIntList = (value: unknown) => {
  if (!Array.isArray(value)) return []

  return value
    .map((entry) => toInteger(entry))
    .filter((entry): entry is number => entry != null)
}

const toIssue = (
  itemId: number,
  scope: TripValidationIssue['scope'],
  severity: TripValidationIssue['severity'],
  code: string,
  message: string,
): TripValidationIssue => ({
  code,
  scope,
  severity,
  message,
  itemId,
})

const buildValidationResult = (
  now: Date,
  status: CoreTripItemValidityStatus,
  issues: TripValidationIssue[],
): TripItemAvailabilityValidationResult => ({
  checkedAt: now.toISOString(),
  expiresAt: new Date(now.getTime() + TRIP_AVAILABILITY_VALIDITY_WINDOW_MS).toISOString(),
  status,
  issues,
})

const validateFlightAvailability = (
  input: FlightAvailabilityValidationInput,
  now: Date,
): TripItemAvailabilityValidationResult => {
  if (!input.inventoryExists) {
    return buildValidationResult(now, 'unavailable', [
      toIssue(
        input.itemId,
        'availability',
        'blocking',
        'inventory_missing',
        `${input.title} is no longer available in inventory.`,
      ),
    ])
  }

  const issues: TripValidationIssue[] = []

  if (!input.serviceDate) {
    return buildValidationResult(now, 'stale', [
      toIssue(
        input.itemId,
        'availability',
        'warning',
        'flight_service_date_missing',
        `${input.title} could not be date-checked because its live service date is missing.`,
      ),
    ])
  }

  let hasWarningOnlyDateMismatch = false
  if (input.startDate && input.startDate !== input.serviceDate) {
    issues.push(
      toIssue(
        input.itemId,
        'availability',
        'warning',
        'flight_date_needs_confirmation',
        `${input.title} needs a fresh flight search to confirm the planned departure date.`,
      ),
    )
    hasWarningOnlyDateMismatch = true
  }

  if (input.seatsRemaining != null && input.seatsRemaining <= 0) {
    issues.push(
      toIssue(
        input.itemId,
        'availability',
        'blocking',
        'flight_sold_out',
        `${input.title} has no remaining seats for the selected itinerary.`,
      ),
    )
  }

  if (issues.some((issue) => issue.severity === 'blocking')) {
    return buildValidationResult(now, 'unavailable', issues)
  }

  if (hasWarningOnlyDateMismatch) {
    return buildValidationResult(now, 'stale', issues)
  }

  return buildValidationResult(now, 'valid', issues)
}

export const validateTripItemAvailability = (
  input: TripItemAvailabilityValidationInput,
  now = new Date(),
): TripItemAvailabilityValidationResult => {
  return validateFlightAvailability(input, now)
}

export const applyPriceDriftToAvailabilityStatus = (
  status: CoreTripItemValidityStatus,
  priceDriftStatus: TripPriceDriftStatus,
): TripItemValidityStatus => {
  if (status !== 'valid') return status
  if (priceDriftStatus === 'increased' || priceDriftStatus === 'decreased') {
    return 'price_only_changed'
  }
  return 'valid'
}

export const readStoredTripItemAvailability = (
  metadata: Record<string, unknown>,
): StoredTripItemAvailabilityCache | null => {
  const root = metadata[TRIP_INTELLIGENCE_METADATA_KEY]
  if (!isRecord(root)) return null

  const availability = root[AVAILABILITY_CACHE_KEY]
  if (!isRecord(availability)) return null

  const checkedAt = toIsoTimestamp(availability.checkedAt)
  const expiresAt = toIsoTimestamp(availability.expiresAt)
  const status = String(availability.status || '').trim()
  const issues = Array.isArray(availability.issues)
    ? availability.issues
        .map((entry) => {
          if (!isRecord(entry)) return null

          const code = String(entry.code || '').trim()
          const scope = entry.scope === 'availability' || entry.scope === 'itinerary' ? entry.scope : 'availability'
          const severity = entry.severity === 'blocking' ? 'blocking' : 'warning'
          const message = String(entry.message || '').trim()
          const itemId = toInteger(entry.itemId)
          const relatedItemIds = toIntList(entry.relatedItemIds)

          if (!code || !message) return null

          return {
            code,
            scope,
            severity,
            message,
            ...(itemId != null ? { itemId } : {}),
            ...(relatedItemIds.length ? { relatedItemIds } : {}),
          } satisfies TripValidationIssue
        })
        .filter((entry): entry is TripValidationIssue => Boolean(entry))
    : []

  if (!checkedAt || !expiresAt) return null
  if (status !== 'valid' && status !== 'unavailable' && status !== 'stale') return null

  return {
    checkedAt,
    expiresAt,
    status,
    issues,
  }
}

export const isStoredTripItemAvailabilityFresh = (
  cache: StoredTripItemAvailabilityCache | null,
  now = new Date(),
) => {
  if (!cache) return false
  const expiresAt = Date.parse(cache.expiresAt)
  return Number.isFinite(expiresAt) && expiresAt > now.getTime()
}

export const writeStoredTripItemAvailability = (
  metadata: Record<string, unknown>,
  result: TripItemAvailabilityValidationResult,
) => {
  const root = isRecord(metadata[TRIP_INTELLIGENCE_METADATA_KEY])
    ? { ...(metadata[TRIP_INTELLIGENCE_METADATA_KEY] as Record<string, unknown>) }
    : {}

  root[AVAILABILITY_CACHE_KEY] = {
    checkedAt: result.checkedAt,
    expiresAt: result.expiresAt,
    status: result.status,
    issues: result.issues,
  }

  return {
    ...metadata,
    [TRIP_INTELLIGENCE_METADATA_KEY]: root,
  }
}
