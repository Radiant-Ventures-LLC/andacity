import assert from 'node:assert/strict'
import test from 'node:test'

import type { TripItem } from '~/types/trips/trip'

const inventoryIdModule: typeof import('../inventory/inventory-id.ts') = await import(
  new URL('../inventory/inventory-id.ts', import.meta.url).href
)
const searchEntityModule: typeof import('../search/search-entity.ts') = await import(
  new URL('../search/search-entity.ts', import.meta.url).href
)
const bookableEntityModule: typeof import('./bookable-entity.ts') = await import(
  new URL('./bookable-entity.ts', import.meta.url).href
)

const { buildFlightInventoryId } = inventoryIdModule

const { toFlightSearchEntity } = searchEntityModule

const {
  BookableEntityValidationError,
  buildBookableEntityPrice,
  isBookableEntity,
  toBookableEntityFromSavedItem,
  toBookableEntityFromSearchEntity,
  toBookableEntityFromTripItem,
} = bookableEntityModule

const flightInventoryId = buildFlightInventoryId({
  airlineCode: 'DL',
  flightNumber: '123',
  departDate: '2026-04-01',
  originCode: 'JFK',
  destinationCode: 'LAX',
})

const buildTripItem = (overrides: Partial<TripItem> = {}): TripItem => ({
  id: 1,
  tripId: 10,
  itemType: 'flight',
  inventoryId: flightInventoryId,
  bookingSessionId: null,
  position: 0,
  locked: false,
  title: 'Delta 123',
  subtitle: 'JFK to LAX',
  startDate: '2026-04-01',
  endDate: '2026-04-01',
  snapshotPriceCents: 39900,
  snapshotCurrencyCode: 'USD',
  snapshotTimestamp: '2026-03-13T18:30:00.000Z',
  currentPriceCents: null,
  currentCurrencyCode: null,
  priceDriftStatus: 'unchanged',
  priceDriftCents: null,
  availabilityConfidence: {} as TripItem['availabilityConfidence'],
  freshness: undefined,
  availabilityStatus: 'valid',
  availabilityCheckedAt: '2026-03-13T18:45:00.000Z',
  availabilityExpiresAt: null,
  revalidation: {
    itemId: 1,
    inventoryId: flightInventoryId,
    checkedAt: '2026-03-13T18:45:00.000Z',
    status: 'valid',
    message: 'Delta 123 still matches the saved inventory snapshot.',
    currentPriceCents: null,
    currentCurrencyCode: null,
    snapshotPriceCents: 39900,
    snapshotCurrencyCode: 'USD',
    priceDeltaCents: null,
    isAvailable: true,
    issues: [],
  },
  bookableEntity: null,
  imageUrl: '/img/flight.jpg',
  meta: [],
  issues: [],
  startCityName: null,
  endCityName: null,
  flightItineraryId: 321,
  liveFlightServiceDate: null,
  liveFlightDepartureAt: null,
  liveFlightArrivalAt: null,
  liveFlightItineraryType: null,
  inventorySnapshot: null,
  metadata: {
    carrier: 'Delta',
  },
  createdAt: '2026-03-13T18:30:00.000Z',
  updatedAt: '2026-03-13T18:30:00.000Z',
  ...overrides,
})

test('maps a flight search entity into a canonical bookable entity', () => {
  const searchEntity = toFlightSearchEntity(
    {
      itineraryId: 321,
      airline: 'Delta',
      airlineCode: 'DL',
      flightNumber: '123',
      serviceDate: '2026-04-01',
      origin: 'New York (JFK)',
      destination: 'Los Angeles (LAX)',
      originCode: 'JFK',
      destinationCode: 'LAX',
      stops: 1,
      duration: '6h 5m',
      cabinClass: 'economy',
      fareCode: 'Y',
      price: 399,
      currency: 'usd',
    },
    {
      departDate: '2026-04-01',
      priceAmountCents: 39900,
      snapshotTimestamp: '2026-03-13T18:30:00.000Z',
    },
  )

  const entity = toBookableEntityFromSearchEntity(searchEntity)

  assert.equal(entity.vertical, 'flight')
  assert.equal(entity.inventoryId, searchEntity.inventoryId)
  assert.equal(entity.price.amountCents, 39900)
  assert.equal(entity.price.currency, 'USD')
  assert.deepEqual(entity.bookingContext, {
    carrier: 'DL',
    flightNumber: '123',
    origin: 'JFK',
    destination: 'LAX',
    departDate: '2026-04-01',
  })
  assert.equal(entity.payload.source, 'search')
  assert.equal(entity.payload.priceSource, 'live')
  assert.ok(isBookableEntity(entity))
})

test('prefers revalidated trip-item pricing when live price is available', () => {
  const item = buildTripItem({
    currentPriceCents: 44900,
    currentCurrencyCode: 'usd',
    revalidation: {
      itemId: 1,
      inventoryId: flightInventoryId,
      checkedAt: '2026-03-13T19:00:00.000Z',
      status: 'price_changed',
      message: 'Delta 123 price changed since you added it to this trip.',
      currentPriceCents: 44900,
      currentCurrencyCode: 'usd',
      snapshotPriceCents: 39900,
      snapshotCurrencyCode: 'USD',
      priceDeltaCents: 5000,
      isAvailable: true,
      issues: [],
    },
  })

  const entity = toBookableEntityFromTripItem(item)

  assert.equal(entity.vertical, 'flight')
  assert.equal(entity.price.amountCents, 44900)
  assert.equal(entity.price.currency, 'USD')
  assert.equal(entity.payload.priceSource, 'live')
  assert.deepEqual(entity.bookingContext, {
    carrier: 'DL',
    flightNumber: '123',
    origin: 'JFK',
    destination: 'LAX',
    departDate: '2026-04-01',
  })
})

test('falls back to snapshot pricing when a trip item has no current price', () => {
  const item = buildTripItem({
    currentPriceCents: null,
    currentCurrencyCode: null,
    revalidation: {
      itemId: 1,
      inventoryId: flightInventoryId,
      checkedAt: '2026-03-13T19:00:00.000Z',
      status: 'valid',
      message: 'Delta 123 still matches the saved inventory snapshot.',
      currentPriceCents: null,
      currentCurrencyCode: null,
      snapshotPriceCents: 39900,
      snapshotCurrencyCode: 'USD',
      priceDeltaCents: null,
      isAvailable: true,
      issues: [],
    },
  })

  const entity = toBookableEntityFromTripItem(item)

  assert.equal(entity.vertical, 'flight')
  assert.equal(entity.price.amountCents, 39900)
  assert.equal(entity.price.currency, 'USD')
  assert.equal(entity.payload.priceSource, 'snapshot')
})

test('rejects trip items whose inventory id is not a canonical flight id', () => {
  assert.throws(
    () =>
      toBookableEntityFromTripItem(
        buildTripItem({
          inventoryId: 'retired:555:2026-04-01:2026-04-05',
        }),
      ),
    BookableEntityValidationError,
  )
})

test('rejects trip items stored with an item type that is no longer supported', () => {
  assert.throws(
    () =>
      toBookableEntityFromTripItem(
        buildTripItem({
          itemType: 'retired' as TripItem['itemType'],
        }),
      ),
    BookableEntityValidationError,
  )
})

test('supports canonical saved items via tripCandidate and direct inventory ids', () => {
  const candidateEntity = toBookableEntityFromSavedItem({
    id: flightInventoryId,
    vertical: 'flights',
    title: 'Delta 123',
    subtitle: 'JFK to LAX',
    price: '$399 total',
    href: '/flights/itinerary/test',
    image: '/img/flight.jpg',
    tripCandidate: {
      itemType: 'flight',
      inventoryId: flightInventoryId,
      providerInventoryId: 321,
      priceCents: 39900,
      currencyCode: 'usd',
      title: 'Delta 123',
      subtitle: 'JFK to LAX',
      metadata: {
        carrier: 'Delta',
        cabinClass: 'economy',
      },
    },
  })

  const displayOnlyEntity = toBookableEntityFromSavedItem({
    id: flightInventoryId,
    vertical: 'flights',
    title: 'Delta 123',
    subtitle: 'JFK to LAX',
    price: '$399',
    href: '/flights/itinerary/test',
  })

  assert.ok(candidateEntity)
  assert.equal(candidateEntity?.vertical, 'flight')
  assert.equal(candidateEntity?.price.amountCents, 39900)
  assert.equal(candidateEntity?.payload.priceSource, 'snapshot')

  assert.ok(displayOnlyEntity)
  assert.equal(displayOnlyEntity?.vertical, 'flight')
  assert.equal(displayOnlyEntity?.price.amountCents, null)
  assert.equal(displayOnlyEntity?.price.displayText, '$399')
  assert.equal(displayOnlyEntity?.payload.priceSource, 'display_only')
})

test('returns null for saved items that cannot be adapted safely', () => {
  const entity = toBookableEntityFromSavedItem({
    id: 'delta-123',
    vertical: 'flights',
    title: 'Delta 123',
    subtitle: 'JFK to LAX',
    price: '$399 total',
    href: '/flights/itinerary/test',
  })

  assert.equal(entity, null)
})

test('returns null for saved items stored under a vertical that is no longer supported', () => {
  const entity = toBookableEntityFromSavedItem({
    id: 'retired:555:2026-04-01:2026-04-05',
    vertical: 'retired' as 'flights',
    title: 'Saved before the flights-only cut',
    price: '$849 total',
    href: '/saved/legacy',
  })

  assert.equal(entity, null)
})

test('normalizes currency and rejects malformed canonical entities', () => {
  const price = buildBookableEntityPrice({
    amountCents: 24000,
    currency: 'usd',
    displayText: '$240 total',
  })

  assert.deepEqual(price, {
    amountCents: 24000,
    currency: 'USD',
    displayText: '$240 total',
  })

  assert.equal(
    isBookableEntity({
      inventoryId: 'not-canonical',
      vertical: 'flight',
      provider: null,
      title: 'Invalid Flight',
      subtitle: null,
      imageUrl: null,
      href: null,
      snapshotTimestamp: null,
      price,
      bookingContext: {
        carrier: 'DL',
        flightNumber: '123',
        origin: 'JFK',
        destination: 'LAX',
        departDate: '2026-04-01',
      },
      payload: {
        source: 'search',
        priceSource: 'live',
        providerInventoryId: 321,
        cabinClass: 'economy',
        fareCode: 'Y',
      },
    }),
    false,
  )
})
