import {
  buildFlightInventoryId,
  parseInventoryId,
} from '../inventory/inventory-id.ts'
import {
  buildFlightEntityHref,
  isBookableEntityPath,
} from '../entities/routing.ts'
import {
  isBookableEntity,
  toBookableEntityFromSearchEntity,
} from '../booking/bookable-entity.ts'
import type {
  BookableEntity,
  FlightBookableEntity,
} from '../../types/bookable-entity'
import type {
  FlightSearchEntity,
  FlightSearchEntityPayload,
  SearchEntity,
  SearchEntityPrice,
} from '../../types/search-entity'

type SearchRecord = Record<string, unknown>

export type FlightSearchEntitySource = {
  id?: string
  itineraryId?: number | null
  serviceDate?: string | null
  requestedServiceDate?: string | null
  airline?: string | null
  airlineCode?: string | null
  flightNumber?: string | number | null
  origin?: string | null
  destination?: string | null
  originCode?: string | null
  destinationCode?: string | null
  stops?: number | null
  duration?: string | null
  cabinClass?: string | null
  fareCode?: string | null
  price?: number | null
  currency?: string | null
}

export type FlightSearchEntityContext = {
  departDate?: string | null
  canonicalFlightNumber?: string | number | null
  priceAmountCents?: number | null
  snapshotTimestamp?: string | null
  imageUrl?: string | null
  href?: string | null
  durationMinutes?: number | null
}

const isRecord = (value: unknown): value is SearchRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const toNullableText = (value: unknown) => {
  const text = String(value ?? '').trim()
  return text ? text : null
}

const hasStringOrNull = (value: unknown): value is string | null =>
  value === null || typeof value === 'string'

const hasIntegerOrNull = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isInteger(value))

const hasOptionalStringOrNull = (record: SearchRecord, key: string) =>
  !(key in record) || hasStringOrNull(record[key])

const hasOptionalIntegerOrNull = (record: SearchRecord, key: string) =>
  !(key in record) || hasIntegerOrNull(record[key])

const toFiniteInteger = (value: unknown) => {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return null
  return Math.round(parsed)
}

const normalizeCurrencyCode = (value: unknown) => {
  const text = toNullableText(value)
  return text ? text.toUpperCase() : null
}

const extractAirportCode = (value: unknown) => {
  const text = toNullableText(value)
  if (!text) return null

  const direct = /^[A-Za-z]{3}$/.exec(text)
  if (direct) return direct[0].toUpperCase()

  const embedded = /\(([A-Za-z]{3})\)/.exec(text)
  if (embedded) return embedded[1].toUpperCase()

  return null
}

const parseDurationMinutes = (value: unknown) => {
  const text = toNullableText(value)
  if (!text) return null

  const match = /^\s*(\d+)\s*h(?:\s+(\d+)\s*m)?\s*$/i.exec(text)
  if (!match) return null

  const hours = Number.parseInt(match[1], 10)
  const minutes = Number.parseInt(match[2] || '0', 10)
  return hours * 60 + minutes
}

const toPriceAmountCents = (amountCents: unknown, amount: unknown) => {
  const cents = toFiniteInteger(amountCents)
  if (cents != null) return Math.max(0, cents)

  const parsedAmount = typeof amount === 'number' ? amount : Number(amount)
  if (!Number.isFinite(parsedAmount)) return null
  return Math.max(0, Math.round(parsedAmount * 100))
}

const toTruthyStrings = (parts: Array<unknown>) =>
  parts
    .map((part) => toNullableText(part))
    .filter((part): part is string => Boolean(part))

export const buildSearchEntityPrice = (input: {
  amountCents?: unknown
  amount?: unknown
  currency?: unknown
  displayText?: unknown
}): SearchEntityPrice => ({
  amountCents: toPriceAmountCents(input.amountCents, input.amount),
  currency: normalizeCurrencyCode(input.currency),
  displayText: toNullableText(input.displayText),
})

export const buildSearchEntityTitle = (...parts: Array<unknown>) =>
  toTruthyStrings(parts).join(' ').trim()

export const buildSearchEntitySubtitle = (
  parts: Array<unknown>,
  separator = ' · ',
) => {
  const subtitle = toTruthyStrings(parts).join(separator).trim()
  return subtitle || null
}

const resolveCanonicalHref = (href: unknown, fallback: () => string) => {
  const normalizedHref = toNullableText(href)
  if (normalizedHref && isBookableEntityPath(normalizedHref)) {
    return normalizedHref
  }

  return fallback()
}

const assertSearchEntity = <TEntity extends SearchEntity>(entity: TEntity): TEntity => {
  const vertical = entity.vertical
  if (!isSearchEntity(entity)) {
    throw new Error(`Invalid canonical search entity for ${vertical}.`)
  }

  return entity
}

const attachBookableSnapshot = <TEntity extends SearchEntity>(entity: TEntity): TEntity => ({
  ...entity,
  bookableSnapshot: toBookableEntityFromSearchEntity(entity),
})

const readBookableSnapshot = (entity: SearchEntity): BookableEntity | null => {
  const snapshot = entity.bookableSnapshot
  if (!isBookableEntity(snapshot)) return null
  if (snapshot.inventoryId !== entity.inventoryId || snapshot.vertical !== entity.vertical) {
    return null
  }

  return snapshot
}

const resolveFlightOriginCode = (source: FlightSearchEntitySource) =>
  toNullableText(source.originCode) ?? extractAirportCode(source.origin)

const resolveFlightDestinationCode = (source: FlightSearchEntitySource) =>
  toNullableText(source.destinationCode) ?? extractAirportCode(source.destination)

const resolveFlightDepartDate = (
  source: FlightSearchEntitySource,
  context: FlightSearchEntityContext,
) =>
  toNullableText(context.departDate) ??
  toNullableText(source.requestedServiceDate) ??
  toNullableText(source.serviceDate)

export const toFlightSearchEntity = (
  source: FlightSearchEntitySource,
  context: FlightSearchEntityContext = {},
): FlightSearchEntity<FlightSearchEntityPayload> => {
  const carrier = toNullableText(source.airlineCode) ?? toNullableText(source.airline)
  const flightNumber = toNullableText(source.flightNumber)
  const canonicalFlightNumber =
    toNullableText(context.canonicalFlightNumber) ??
    flightNumber ??
    toNullableText(source.id) ??
    (source.itineraryId != null ? String(source.itineraryId) : null)
  const departDate = resolveFlightDepartDate(source, context)
  const originCode = resolveFlightOriginCode(source)
  const destinationCode = resolveFlightDestinationCode(source)
  const inventoryId = buildFlightInventoryId({
    airlineCode: carrier || '',
    flightNumber: canonicalFlightNumber || '',
    departDate: departDate || '',
    originCode: originCode || toNullableText(source.origin) || '',
    destinationCode: destinationCode || toNullableText(source.destination) || '',
  })
  const title =
    buildSearchEntityTitle(source.airline, flightNumber) ||
    buildSearchEntityTitle(source.airline) ||
    buildSearchEntityTitle(source.origin, 'to', source.destination) ||
    inventoryId
  const subtitle =
    buildSearchEntitySubtitle([
      toNullableText(source.origin) && toNullableText(source.destination)
        ? `${toNullableText(source.origin)} to ${toNullableText(source.destination)}`
        : null,
    ])

  return attachBookableSnapshot(
    assertSearchEntity({
    inventoryId,
    vertical: 'flight',
    provider: toNullableText(source.airline),
    snapshotTimestamp: toNullableText(context.snapshotTimestamp),
    price: buildSearchEntityPrice({
      amountCents: context.priceAmountCents,
      amount: source.price,
      currency: source.currency,
    }),
    title,
    subtitle,
    imageUrl: toNullableText(context.imageUrl),
    href: resolveCanonicalHref(context.href, () => buildFlightEntityHref(inventoryId)),
    payload: {
      providerInventoryId: toFiniteInteger(source.itineraryId),
      airlineCode: carrier,
      flightNumber,
      departDate,
      originCode,
      destinationCode,
      cabinClass: toNullableText(source.cabinClass),
      fareCode: toNullableText(source.fareCode),
    },
    route: {
      origin: originCode ?? toNullableText(source.origin),
      destination: destinationCode ?? toNullableText(source.destination),
      departDate,
    },
    metadata: {
      carrier: toNullableText(source.airline),
      flightNumber,
      stops: toFiniteInteger(source.stops),
      durationMinutes:
        toFiniteInteger(context.durationMinutes) ?? parseDurationMinutes(source.duration),
    },
    }),
  )
}

export function toBookableEntity(
  entity: FlightSearchEntity<FlightSearchEntityPayload>,
): FlightBookableEntity
export function toBookableEntity<TPayload extends Record<string, unknown>>(
  entity: SearchEntity<TPayload>,
): BookableEntity
export function toBookableEntity<TPayload extends Record<string, unknown>>(
  entity: SearchEntity<TPayload>,
): BookableEntity {
  return readBookableSnapshot(entity) ?? toBookableEntityFromSearchEntity(entity)
}

export const isSearchEntity = (value: unknown): value is SearchEntity => {
  if (!isRecord(value)) return false

  const inventoryId = toNullableText(value.inventoryId)
  const vertical = toNullableText(value.vertical)
  const title = toNullableText(value.title)
  if (!inventoryId || !vertical || !title) return false

  const parsedInventory = parseInventoryId(inventoryId)
  if (!parsedInventory || parsedInventory.vertical !== vertical) return false

  if (
    vertical !== 'flight' ||
    !hasStringOrNull(value.provider) ||
    !hasStringOrNull(value.snapshotTimestamp) ||
    !hasStringOrNull(value.subtitle) ||
    !hasStringOrNull(value.imageUrl) ||
    !hasStringOrNull(value.href) ||
    !isRecord(value.payload)
  ) {
    return false
  }

  if (!isRecord(value.price)) return false
  const currency = normalizeCurrencyCode(value.price.currency)
  if (
    !hasIntegerOrNull(value.price.amountCents) ||
    !hasStringOrNull(value.price.currency) ||
    value.price.currency !== currency ||
    (value.price.displayText !== undefined && !hasStringOrNull(value.price.displayText))
  ) {
    return false
  }

  if ('bookableSnapshot' in value) {
    if (value.bookableSnapshot !== null && value.bookableSnapshot !== undefined) {
      if (!isBookableEntity(value.bookableSnapshot)) return false
      if (
        value.bookableSnapshot.inventoryId !== inventoryId ||
        value.bookableSnapshot.vertical !== vertical
      ) {
        return false
      }
    }
  }

  if (!isRecord(value.route) || !isRecord(value.metadata)) return false

  return (
    hasStringOrNull(value.route.origin) &&
    hasStringOrNull(value.route.destination) &&
    hasStringOrNull(value.route.departDate) &&
    hasOptionalStringOrNull(value.metadata, 'carrier') &&
    hasOptionalStringOrNull(value.metadata, 'flightNumber') &&
    hasOptionalIntegerOrNull(value.metadata, 'stops') &&
    hasOptionalIntegerOrNull(value.metadata, 'durationMinutes')
  )
}
