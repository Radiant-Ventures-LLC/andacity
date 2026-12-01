import { parseInventoryId } from '~/lib/inventory/inventory-id'
import type {
  BookableEntity,
  BookableEntityPrice,
  BookableEntitySource,
  BookablePriceSource,
  BookableVertical,
  FlightBookableEntity,
  FlightBookableEntityPayload,
} from '~/types/bookable-entity'
import type { SavedItem, SavedVertical } from '~/types/save-compare/saved-item'
import type { FlightSearchEntity, SearchEntity } from '~/types/search-entity'
import type {
  FlightPolicySummary,
  FlightProviderMetadata,
  FlightSegmentSummary,
} from '~/types/flights/provider'
import type { TripItem, TripItemCandidate } from '~/types/trips/trip'

export class BookableEntityValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BookableEntityValidationError'
  }
}

const SAVED_TO_BOOKABLE_VERTICAL: Record<SavedVertical, BookableVertical> = {
  flights: 'flight',
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const toNullableText = (value: unknown) => {
  const text = String(value ?? '').trim()
  return text ? text : null
}

const toNonNegativeInteger = (value: unknown) => {
  if (value == null || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return null
  return Math.max(0, Math.round(parsed))
}

const toPositiveInteger = (value: unknown) => {
  const parsed = toNonNegativeInteger(value)
  return parsed == null || parsed < 1 ? null : parsed
}

const normalizeCurrencyCode = (value: unknown) => {
  const text = toNullableText(value)?.toUpperCase() || null
  return text && /^[A-Z]{3}$/.test(text) ? text : null
}

const normalizeTimestamp = (value: unknown) => {
  const text = toNullableText(value)
  if (!text) return null
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? text : date.toISOString()
}

const cloneFlightSegments = (
  segments: FlightSegmentSummary[] | null | undefined,
): FlightSegmentSummary[] | null | undefined => {
  if (!Array.isArray(segments)) {
    return segments == null ? segments : undefined
  }

  return segments.map((segment) => ({ ...segment }))
}

const cloneFlightPolicy = (
  policy: FlightPolicySummary | null | undefined,
): FlightPolicySummary | null | undefined => {
  if (!policy) return policy
  return { ...policy }
}

const cloneFlightProviderMetadata = (
  metadata: FlightProviderMetadata | null | undefined,
): FlightProviderMetadata | null | undefined => {
  if (!metadata) return metadata
  return { ...metadata }
}

const readMetadata = (value: unknown) => (isRecord(value) ? value : {})

const assertBookableInventory = (
  inventoryId: unknown,
  vertical: unknown,
) => {
  const normalizedInventoryId = toNullableText(inventoryId)
  if (!normalizedInventoryId) {
    throw new BookableEntityValidationError('Bookable entity inventoryId is required.')
  }

  const normalizedVertical = toNullableText(vertical)
  if (normalizedVertical !== 'flight') {
    throw new BookableEntityValidationError('Bookable entity vertical is invalid.')
  }

  const parsedInventory = parseInventoryId(normalizedInventoryId)
  if (!parsedInventory) {
    throw new BookableEntityValidationError(
      `Bookable entity inventoryId "${normalizedInventoryId}" is not canonical.`,
    )
  }

  if (parsedInventory.vertical !== normalizedVertical) {
    throw new BookableEntityValidationError(
      `Bookable entity inventoryId "${normalizedInventoryId}" does not match vertical "${normalizedVertical}".`,
    )
  }

  return parsedInventory
}

const assertBookableTitle = (value: unknown) => {
  const title = toNullableText(value)
  if (!title) {
    throw new BookableEntityValidationError('Bookable entity title is required.')
  }

  return title
}

const resolvePriceSource = (
  price: BookableEntityPrice,
  preferred: Exclude<BookablePriceSource, 'display_only'>,
) => {
  if (price.amountCents != null && price.currency) return preferred
  if (price.displayText) return 'display_only'
  return preferred
}

export const buildBookableEntityPrice = (input: {
  amountCents?: unknown
  currency?: unknown
  displayText?: unknown
}): BookableEntityPrice => ({
  amountCents: toNonNegativeInteger(input.amountCents),
  currency: normalizeCurrencyCode(input.currency),
  displayText: toNullableText(input.displayText),
})

export const buildBookableEntityPayload = <TPayload extends Record<string, unknown>>(
  payload: TPayload,
): TPayload => ({ ...payload })

const buildFlightEntity = (input: {
  inventoryId: string
  provider: string | null
  title: string
  subtitle: string | null
  imageUrl: string | null
  href: string | null
  snapshotTimestamp: string | null
  price: BookableEntityPrice
  source: BookableEntitySource
  priceSource?: BookablePriceSource
  providerInventoryId: number | null
  cabinClass: string | null
  fareCode: string | null
  departureAt?: string | null
  arrivalAt?: string | null
  itineraryType?: FlightBookableEntityPayload['itineraryType']
  policy?: FlightBookableEntityPayload['policy']
  segments?: FlightBookableEntityPayload['segments']
  providerMetadata?: FlightBookableEntityPayload['providerMetadata']
  carrier: string | null
  flightNumber: string | null
  origin: string | null
  destination: string | null
  departDate: string | null
}): FlightBookableEntity => {
  const priceSource =
    input.priceSource ||
    resolvePriceSource(input.price, input.source === 'search' ? 'live' : 'snapshot')

  return {
    inventoryId: input.inventoryId,
    vertical: 'flight',
    provider: input.provider,
    title: assertBookableTitle(input.title),
    subtitle: input.subtitle,
    imageUrl: input.imageUrl,
    href: input.href,
    snapshotTimestamp: input.snapshotTimestamp,
    price: input.price,
    bookingContext: {
      carrier: input.carrier,
      flightNumber: input.flightNumber,
      origin: input.origin,
      destination: input.destination,
      departDate: input.departDate,
    },
    payload: buildBookableEntityPayload<FlightBookableEntityPayload>({
      source: input.source,
      priceSource,
      providerInventoryId: input.providerInventoryId,
      cabinClass: input.cabinClass,
      fareCode: input.fareCode,
      departureAt: toNullableText(input.departureAt),
      arrivalAt: toNullableText(input.arrivalAt),
      itineraryType: input.itineraryType || null,
      policy: cloneFlightPolicy(input.policy) || null,
      segments: cloneFlightSegments(input.segments) || null,
      providerMetadata: cloneFlightProviderMetadata(input.providerMetadata) || null,
    }),
  }
}

const readTripItemProviderInventoryId = (item: TripItem) => item.flightItineraryId

const resolveTripItemPrice = (item: TripItem) => {
  const livePrice = buildBookableEntityPrice({
    amountCents:
      item.revalidation.currentPriceCents ??
      item.currentPriceCents,
    currency:
      item.revalidation.currentCurrencyCode ??
      item.currentCurrencyCode,
  })

  if (livePrice.amountCents != null && livePrice.currency) {
    return {
      price: livePrice,
      priceSource: 'live' as const,
    }
  }

  return {
    price: buildBookableEntityPrice({
      amountCents: item.snapshotPriceCents,
      currency: item.snapshotCurrencyCode,
    }),
    priceSource: 'snapshot' as const,
  }
}

const resolveTripCandidatePrice = (
  candidate: TripItemCandidate,
  displayText?: string | null,
) => {
  const snapshotPrice = buildBookableEntityPrice({
    amountCents: candidate.priceCents,
    currency: candidate.currencyCode,
    displayText,
  })

  if (snapshotPrice.amountCents != null && snapshotPrice.currency) {
    return {
      price: snapshotPrice,
      priceSource: 'snapshot' as const,
    }
  }

  return {
    price: buildBookableEntityPrice({
      displayText,
    }),
    priceSource: 'display_only' as const,
  }
}

const resolveSavedItemBase = (item: SavedItem) => ({
  provider: null,
  title: assertBookableTitle(item.title),
  subtitle: toNullableText(item.subtitle),
  imageUrl: toNullableText(item.image),
  href: toNullableText(item.href),
  snapshotTimestamp: null,
})

export const toBookableEntityFromTripCandidate = (
  candidate: TripItemCandidate,
  options: {
    title?: string | null
    subtitle?: string | null
    imageUrl?: string | null
    href?: string | null
    priceDisplayText?: string | null
    provider?: string | null
    snapshotTimestamp?: string | null
    source?: BookableEntitySource
  } = {},
): BookableEntity => {
  const parsedInventory = assertBookableInventory(candidate.inventoryId, candidate.itemType)
  const metadata = readMetadata(candidate.metadata)
  const resolvedPrice = resolveTripCandidatePrice(candidate, options.priceDisplayText)
  const source = options.source || 'saved_item'

  return assertBookableEntity(
    buildFlightEntity({
      inventoryId: candidate.inventoryId,
      provider: toNullableText(options.provider) ?? toNullableText(metadata.carrier),
      title: options.title || candidate.title || candidate.inventoryId,
      subtitle: toNullableText(options.subtitle) ?? toNullableText(candidate.subtitle),
      imageUrl: toNullableText(options.imageUrl) ?? toNullableText(candidate.imageUrl),
      href: toNullableText(options.href),
      snapshotTimestamp: normalizeTimestamp(options.snapshotTimestamp),
      price: resolvedPrice.price,
      source,
      priceSource: resolvedPrice.priceSource,
      providerInventoryId:
        toPositiveInteger(candidate.providerInventoryId) ??
        toPositiveInteger(metadata.providerInventoryId),
      cabinClass: toNullableText(metadata.cabinClass),
      fareCode: toNullableText(metadata.fareCode),
      carrier: parsedInventory.airlineCode,
      flightNumber: parsedInventory.flightNumber,
      origin: parsedInventory.originCode,
      destination: parsedInventory.destinationCode,
      departDate: parsedInventory.departDate,
    }),
  )
}

const readSearchEntityBookableSnapshot = (entity: SearchEntity): BookableEntity | null => {
  const snapshot = entity.bookableSnapshot
  if (!isBookableEntity(snapshot)) return null
  if (snapshot.inventoryId !== entity.inventoryId || snapshot.vertical !== entity.vertical) {
    return null
  }

  return snapshot
}

export const toBookableEntityFromSearchEntity = (entity: SearchEntity): BookableEntity => {
  const existingSnapshot = readSearchEntityBookableSnapshot(entity)
  if (existingSnapshot) {
    return existingSnapshot
  }

  const parsedInventory = assertBookableInventory(entity.inventoryId, entity.vertical)

  const flight = entity as FlightSearchEntity
  const providerInventoryId = toPositiveInteger(flight.payload.providerInventoryId)
  const routeFlightNumberFallback =
    providerInventoryId != null && parsedInventory.flightNumber === String(providerInventoryId)
      ? null
      : parsedInventory.flightNumber
  return assertBookableEntity(
    buildFlightEntity({
      inventoryId: flight.inventoryId,
      provider: toNullableText(flight.provider),
      title: flight.title,
      subtitle: toNullableText(flight.subtitle),
      imageUrl: toNullableText(flight.imageUrl),
      href: toNullableText(flight.href),
      snapshotTimestamp: normalizeTimestamp(flight.snapshotTimestamp),
      price: buildBookableEntityPrice(flight.price),
      source: 'search',
      priceSource: 'live',
      providerInventoryId,
      cabinClass: toNullableText(flight.payload.cabinClass),
      fareCode: toNullableText(flight.payload.fareCode),
      departureAt: toNullableText(flight.payload.departureAt),
      arrivalAt: toNullableText(flight.payload.arrivalAt),
      itineraryType: flight.payload.itineraryType || null,
      policy: cloneFlightPolicy(flight.payload.policy) || null,
      segments: cloneFlightSegments(flight.payload.segments) || null,
      providerMetadata: cloneFlightProviderMetadata(flight.payload.providerMetadata) || null,
      carrier:
        toNullableText(flight.payload.airlineCode) ??
        toNullableText(flight.metadata.carrier) ??
        parsedInventory.airlineCode,
      flightNumber:
        toNullableText(flight.payload.flightNumber) ??
        toNullableText(flight.metadata.flightNumber) ??
        routeFlightNumberFallback,
      origin:
        toNullableText(flight.route.origin) ??
        toNullableText(flight.payload.originCode) ??
        parsedInventory.originCode,
      destination:
        toNullableText(flight.route.destination) ??
        toNullableText(flight.payload.destinationCode) ??
        parsedInventory.destinationCode,
      departDate:
        toNullableText(flight.route.departDate) ??
        toNullableText(flight.payload.departDate) ??
        parsedInventory.departDate,
    }),
  )
}

export const toBookableEntityFromTripItem = (item: TripItem): BookableEntity => {
  const parsedInventory = assertBookableInventory(item.inventoryId, item.itemType)
  const metadata = readMetadata(item.metadata)
  const resolvedPrice = resolveTripItemPrice(item)
  const providerInventoryId = readTripItemProviderInventoryId(item)

  return assertBookableEntity(
    buildFlightEntity({
      inventoryId: item.inventoryId,
      provider: toNullableText(metadata.carrier) ?? toNullableText(metadata.provider),
      title: item.title,
      subtitle: toNullableText(item.subtitle),
      imageUrl: toNullableText(item.imageUrl),
      href: toNullableText(metadata.href),
      snapshotTimestamp: normalizeTimestamp(item.snapshotTimestamp),
      price: resolvedPrice.price,
      source: 'trip_item',
      priceSource: resolvedPrice.priceSource,
      providerInventoryId:
        toPositiveInteger(providerInventoryId) ??
        toPositiveInteger(metadata.providerInventoryId),
      cabinClass: toNullableText(metadata.cabinClass),
      fareCode: toNullableText(metadata.fareCode),
      carrier: parsedInventory.airlineCode,
      flightNumber: parsedInventory.flightNumber,
      origin: parsedInventory.originCode,
      destination: parsedInventory.destinationCode,
      departDate: parsedInventory.departDate,
    }),
  )
}

export const toBookableEntityFromSavedItem = (
  item: SavedItem,
): BookableEntity | null => {
  const base = resolveSavedItemBase(item)
  const tripCandidate = item.tripCandidate
  if (tripCandidate) {
    const expectedVertical = SAVED_TO_BOOKABLE_VERTICAL[item.vertical]
    if (tripCandidate.itemType !== expectedVertical) {
      return null
    }

    return toBookableEntityFromTripCandidate(tripCandidate, {
      source: 'saved_item',
      provider: base.provider,
      title: base.title,
      subtitle: base.subtitle,
      imageUrl: base.imageUrl,
      href: base.href,
      priceDisplayText: toNullableText(item.price),
    })
  }

  const savedInventoryId = toNullableText(item.id)
  const vertical = SAVED_TO_BOOKABLE_VERTICAL[item.vertical]
  if (!savedInventoryId) return null

  const parsedInventory = parseInventoryId(savedInventoryId)
  if (!parsedInventory || parsedInventory.vertical !== vertical) {
    return null
  }

  const displayPrice = buildBookableEntityPrice({
    displayText: item.price,
  })

  return assertBookableEntity(
    buildFlightEntity({
      inventoryId: savedInventoryId,
      provider: base.provider,
      title: base.title,
      subtitle: base.subtitle,
      imageUrl: base.imageUrl,
      href: base.href,
      snapshotTimestamp: base.snapshotTimestamp,
      price: displayPrice,
      source: 'saved_item',
      priceSource: 'display_only',
      providerInventoryId: null,
      cabinClass: null,
      fareCode: null,
      carrier: parsedInventory.airlineCode,
      flightNumber: parsedInventory.flightNumber,
      origin: parsedInventory.originCode,
      destination: parsedInventory.destinationCode,
      departDate: parsedInventory.departDate,
    }),
  )
}

export const isBookableEntity = (value: unknown): value is BookableEntity => {
  if (!isRecord(value)) return false

  const vertical = toNullableText(value.vertical)
  const inventoryId = toNullableText(value.inventoryId)
  const title = toNullableText(value.title)
  if (!vertical || !inventoryId || !title) return false

  const parsedInventory = parseInventoryId(inventoryId)
  if (!parsedInventory || parsedInventory.vertical !== vertical) return false

  if (
    !hasNullableString(value.provider) ||
    !hasNullableString(value.subtitle) ||
    !hasNullableString(value.imageUrl) ||
    !hasNullableString(value.href) ||
    !hasNullableString(value.snapshotTimestamp) ||
    !isRecord(value.price) ||
    !isRecord(value.bookingContext) ||
    !isRecord(value.payload)
  ) {
    return false
  }

  if (
    toNonNegativeInteger(value.price.amountCents) !==
      (value.price.amountCents == null ? null : value.price.amountCents) ||
    normalizeCurrencyCode(value.price.currency) !==
      (value.price.currency == null ? null : value.price.currency) ||
    (value.price.displayText !== undefined && !hasNullableString(value.price.displayText))
  ) {
    return false
  }

  if (
    value.payload.source !== 'search' &&
    value.payload.source !== 'trip_item' &&
    value.payload.source !== 'saved_item'
  ) {
    return false
  }

  if (
    value.payload.priceSource !== 'live' &&
    value.payload.priceSource !== 'snapshot' &&
    value.payload.priceSource !== 'display_only'
  ) {
    return false
  }

  if (!hasNullablePositiveInteger(value.payload.providerInventoryId)) return false

  if (vertical !== 'flight') return false

  return (
    hasNullableString(value.bookingContext.carrier) &&
    hasNullableString(value.bookingContext.flightNumber) &&
    hasNullableString(value.bookingContext.origin) &&
    hasNullableString(value.bookingContext.destination) &&
    hasNullableString(value.bookingContext.departDate) &&
    hasOptionalNullableString(value.payload.cabinClass) &&
    hasOptionalNullableString(value.payload.fareCode)
  )
}

export const assertBookableEntity = <TEntity extends BookableEntity>(
  entity: TEntity,
): TEntity => {
  const parsedInventory = assertBookableInventory(entity.inventoryId, entity.vertical)
  assertBookableTitle(entity.title)

  if (!isBookableEntity(entity)) {
    throw new BookableEntityValidationError(
      `Invalid canonical bookable entity for ${parsedInventory.vertical}.`,
    )
  }

  return entity
}

const hasNullableString = (value: unknown): value is string | null =>
  value === null || typeof value === 'string'

const hasOptionalNullableString = (
  value: unknown,
): value is string | null | undefined => value === undefined || hasNullableString(value)

const hasNullablePositiveInteger = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isInteger(value) && value > 0)
