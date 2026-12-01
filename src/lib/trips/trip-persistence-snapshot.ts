import { isBookableEntity } from '~/lib/booking/bookable-entity'
import type { BookableEntity } from '~/types/bookable-entity'
import type {
  TripItemAvailabilitySnapshot,
  TripItemFlightAvailabilitySnapshot,
  TripItemInventorySnapshot,
  TripItemType,
} from '~/types/trips/trip'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const toNullableText = (value: unknown) => {
  const text = String(value ?? '').trim()
  return text ? text : null
}

const toIsoDate = (value: unknown) => {
  const text = toNullableText(value)
  return text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null
}

const toIsoTimestamp = (value: unknown) => {
  const text = toNullableText(value)
  if (!text) return null
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const toInteger = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? Math.round(parsed) : null
}

const toPositiveInteger = (value: unknown) => {
  const parsed = toInteger(value)
  return parsed != null && parsed > 0 ? parsed : null
}

const toFlightItineraryType = (
  value: unknown,
): TripItemFlightAvailabilitySnapshot['itineraryType'] => {
  return value === 'one-way' || value === 'round-trip' ? value : null
}

export const normalizeStoredBookableEntitySnapshot = (
  value: unknown,
  itemType: TripItemType,
  inventoryId: string,
): BookableEntity | null => {
  if (!isBookableEntity(value)) return null
  if (value.vertical !== itemType || value.inventoryId !== inventoryId) return null
  return value
}

export const buildFlightTripItemAvailabilitySnapshot = (input: {
  snapshotTimestamp?: unknown
  serviceDate?: unknown
  departureAt?: unknown
  arrivalAt?: unknown
  seatsRemaining?: unknown
  itineraryType?: unknown
}): TripItemFlightAvailabilitySnapshot | null => {
  const snapshotTimestamp = toIsoTimestamp(input.snapshotTimestamp)
  const serviceDate = toIsoDate(input.serviceDate)
  const departureAt = toIsoTimestamp(input.departureAt)
  const arrivalAt = toIsoTimestamp(input.arrivalAt)
  const seatsRemaining = toInteger(input.seatsRemaining)
  const itineraryType = toFlightItineraryType(input.itineraryType)

  if (
    !snapshotTimestamp &&
    !serviceDate &&
    !departureAt &&
    !arrivalAt &&
    seatsRemaining == null &&
    !itineraryType
  ) {
    return null
  }

  return {
    itemType: 'flight',
    source: 'flight_inventory',
    snapshotTimestamp,
    serviceDate,
    departureAt,
    arrivalAt,
    seatsRemaining,
    itineraryType,
  }
}

export const normalizeStoredTripItemAvailabilitySnapshot = (
  itemType: TripItemType,
  value: unknown,
): TripItemAvailabilitySnapshot | null => {
  if (itemType !== 'flight') return null

  const snapshot = isRecord(value) ? value : {}

  return buildFlightTripItemAvailabilitySnapshot({
    snapshotTimestamp: snapshot.snapshotTimestamp,
    serviceDate: snapshot.serviceDate,
    departureAt: snapshot.departureAt,
    arrivalAt: snapshot.arrivalAt,
    seatsRemaining: snapshot.seatsRemaining,
    itineraryType: snapshot.itineraryType,
  })
}

export const buildTripItemInventorySnapshotModel = (input: {
  id?: unknown
  itemType: TripItemType
  inventoryId: string
  providerInventoryId?: unknown
  bookableEntity?: unknown
  availabilitySnapshot?: unknown
}): TripItemInventorySnapshot | null => {
  const id = toPositiveInteger(input.id)
  const providerInventoryId = toPositiveInteger(input.providerInventoryId)
  const bookableEntity = normalizeStoredBookableEntitySnapshot(
    input.bookableEntity,
    input.itemType,
    input.inventoryId,
  )
  const availability = normalizeStoredTripItemAvailabilitySnapshot(
    input.itemType,
    input.availabilitySnapshot,
  )

  if (id == null && providerInventoryId == null && !bookableEntity && !availability) {
    return null
  }

  return {
    id,
    providerInventoryId,
    bookableEntity,
    availability,
  }
}
