import { parseInventoryId } from '~/lib/inventory/inventory-id'
import { validateBookingSession } from '~/lib/booking/validateBookingSession'
import type { BookableEntity } from '~/types/bookable-entity'
import type { BookingSession, BookingSessionSource } from '~/types/booking'
import type { PriceQuote } from '~/types/pricing'

export const BOOKING_SESSION_DEFAULT_TTL_MS = 15 * 60 * 1000

const cloneValue = <T>(value: T): T => {
  if (typeof globalThis.structuredClone === 'function') {
    return globalThis.structuredClone(value)
  }

  return value
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const toNullableText = (value: unknown) => {
  const text = String(value ?? '').trim()
  return text ? text : null
}

const toPositiveInteger = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null
}

const normalizeTimestamp = (value: Date | string | null | undefined) => {
  const date = value instanceof Date ? value : value ? new Date(value) : new Date()
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

export const createBookingSessionId = () => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `bks_${globalThis.crypto.randomUUID()}`
  }

  return `bks_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export const buildPriceQuoteFromBookableEntity = (entity: BookableEntity): PriceQuote | null => {
  if (entity.price.amountCents == null || !entity.price.currency) {
    return null
  }

  return {
    currency: entity.price.currency,
    amount: entity.price.amountCents / 100,
  }
}

export const resolveBookingSessionProvider = (entity: BookableEntity): string => {
  return entity.vertical
}

export const buildBookingSessionProviderMetadata = (
  entity: BookableEntity,
): Record<string, unknown> | null => {
  const provider = resolveBookingSessionProvider(entity)
  const parsedFlight = parseInventoryId(entity.inventoryId)
  const base = {
    inventoryId: entity.inventoryId,
    vertical: entity.vertical,
    provider,
    providerName: entity.payload.providerMetadata?.providerName || entity.provider || provider,
    providerInventoryId: toPositiveInteger(entity.payload.providerInventoryId),
    href: toNullableText(entity.href),
  } satisfies Record<string, unknown>

  return {
    ...base,
    carrier:
      toNullableText(entity.bookingContext.carrier) ||
      toNullableText(parsedFlight?.airlineCode),
    // Keep canonical fallback tokens available for session validation even when
    // the visible UI intentionally hides a numeric route placeholder.
    flightNumber:
      toNullableText(entity.bookingContext.flightNumber) ||
      toNullableText(parsedFlight?.flightNumber),
    origin: toNullableText(entity.bookingContext.origin),
    destination: toNullableText(entity.bookingContext.destination),
    departDate: toNullableText(entity.bookingContext.departDate),
    cabinClass: toNullableText(entity.payload.cabinClass),
    fareCode: toNullableText(entity.payload.fareCode),
    itineraryType:
      toNullableText(entity.payload.providerMetadata?.itineraryType) ||
      toNullableText(entity.payload.itineraryType),
    requestedServiceDate: toNullableText(entity.payload.providerMetadata?.requestedServiceDate),
    serviceDate:
      toNullableText(entity.payload.providerMetadata?.serviceDate) ||
      toNullableText(entity.bookingContext.departDate),
    departureAt: toNullableText(entity.payload.departureAt),
    arrivalAt: toNullableText(entity.payload.arrivalAt),
    policy: cloneValue(entity.payload.policy || null),
    segments: cloneValue(entity.payload.segments || null),
    rawProviderMetadata: cloneValue(entity.payload.providerMetadata || null),
  }
}

export const buildBookingSession = (input: {
  entity: BookableEntity
  price: PriceQuote
  createdAt?: Date | string | null
  ttlMs?: number
  source?: BookingSessionSource
  tripItemId?: number | null
  sessionId?: string | null
}): BookingSession | null => {
  const createdAt = normalizeTimestamp(input.createdAt)
  const ttlMs = Math.max(1000, Math.round(Number(input.ttlMs ?? BOOKING_SESSION_DEFAULT_TTL_MS) || 0))
  const expiresAt = new Date(Date.parse(createdAt) + ttlMs).toISOString()
  const providerMetadata = buildBookingSessionProviderMetadata(input.entity)

  if (!providerMetadata || !isRecord(providerMetadata)) {
    return null
  }

  const session: BookingSession = {
    sessionId: toNullableText(input.sessionId) || createBookingSessionId(),
    inventoryId: input.entity.inventoryId,
    vertical: input.entity.vertical,
    provider: resolveBookingSessionProvider(input.entity),
    status: 'active',
    source: input.source === 'trip_item' ? 'trip_item' : 'inventory',
    tripItemId: toPositiveInteger(input.tripItemId) ?? null,
    entity: cloneValue(input.entity),
    price: cloneValue(input.price),
    providerMetadata,
    createdAt,
    expiresAt,
  }

  return validateBookingSession(session, { now: createdAt }) ? session : null
}
