import assert from 'node:assert/strict'
import test from 'node:test'

import type { FlightBookableEntity } from '~/types/bookable-entity'
import type { TripItem } from '~/types/trips/trip'

const searchEntityModule: typeof import('../search/search-entity.ts') = await import(
  new URL('../search/search-entity.ts', import.meta.url).href
)
const bookableEntityModule: typeof import('./bookable-entity.ts') = await import(
  new URL('./bookable-entity.ts', import.meta.url).href
)
const bookingSessionStoreModule: typeof import('./bookingSessionStore.ts') = await import(
  new URL('./bookingSessionStore.ts', import.meta.url).href
)
const buildBookingSessionModule: typeof import('./buildBookingSession.ts') = await import(
  new URL('./buildBookingSession.ts', import.meta.url).href
)
const createBookingSessionModule: typeof import('./createBookingSession.ts') = await import(
  new URL('./createBookingSession.ts', import.meta.url).href
)
const getBookingSessionModule: typeof import('./getBookingSession.ts') = await import(
  new URL('./getBookingSession.ts', import.meta.url).href
)
const invalidateBookingSessionModule: typeof import('./invalidateBookingSession.ts') = await import(
  new URL('./invalidateBookingSession.ts', import.meta.url).href
)
const validateBookingSessionModule: typeof import('./validateBookingSession.ts') = await import(
  new URL('./validateBookingSession.ts', import.meta.url).href
)

const { toFlightSearchEntity } = searchEntityModule

const { toBookableEntityFromSearchEntity } = bookableEntityModule
const { createInMemoryBookingSessionStore } = bookingSessionStoreModule
const { buildBookingSession } = buildBookingSessionModule
const { createBookingSession, createBookingSessionFromTripItem } = createBookingSessionModule
const { getBookingSession } = getBookingSessionModule
const { invalidateBookingSession } = invalidateBookingSessionModule
const { validateBookingSession } = validateBookingSessionModule

const CHECKED_AT = '2026-03-13T18:30:00.000Z'

const buildFlightEntity = (
  overrides: { itineraryId?: number; flightNumber?: string } = {},
): FlightBookableEntity =>
  toBookableEntityFromSearchEntity(
    toFlightSearchEntity(
      {
        itineraryId: overrides.itineraryId ?? 321,
        airline: 'SkyJet',
        airlineCode: 'SJ',
        flightNumber: overrides.flightNumber ?? '120',
        serviceDate: '2026-04-01',
        origin: 'Denver',
        destination: 'Seattle',
        originCode: 'DEN',
        destinationCode: 'SEA',
        stops: 0,
        duration: '3h 2m',
        cabinClass: 'economy',
        fareCode: 'basic',
        price: 229,
        currency: 'USD',
      },
      {
        departDate: '2026-04-01',
        priceAmountCents: 22900,
        snapshotTimestamp: CHECKED_AT,
      },
    ),
  ) as FlightBookableEntity

const buildFlightTripItem = (overrides: Partial<TripItem> = {}): TripItem => {
  const entity = buildFlightEntity()

  return {
    id: 91,
    tripId: 12,
    itemType: 'flight',
    inventoryId: entity.inventoryId,
    bookingSessionId: null,
    position: 0,
    locked: false,
    title: entity.title,
    subtitle: entity.subtitle,
    startDate: entity.bookingContext.departDate,
    endDate: entity.bookingContext.departDate,
    snapshotPriceCents: entity.price.amountCents || 0,
    snapshotCurrencyCode: entity.price.currency || 'USD',
    snapshotTimestamp: entity.snapshotTimestamp || CHECKED_AT,
    currentPriceCents: null,
    currentCurrencyCode: null,
    priceDriftStatus: 'unchanged',
    priceDriftCents: null,
    availabilityConfidence: {} as TripItem['availabilityConfidence'],
    freshness: undefined,
    availabilityStatus: 'valid',
    availabilityCheckedAt: CHECKED_AT,
    availabilityExpiresAt: '2026-03-14T00:30:00.000Z',
    revalidation: {
      itemId: 91,
      inventoryId: entity.inventoryId,
      checkedAt: CHECKED_AT,
      status: 'valid',
      message: `${entity.title} still matches the saved inventory snapshot.`,
      currentPriceCents: null,
      currentCurrencyCode: null,
      snapshotPriceCents: entity.price.amountCents || 0,
      snapshotCurrencyCode: entity.price.currency || 'USD',
      priceDeltaCents: null,
      isAvailable: true,
      issues: [],
    },
    bookableEntity: null,
    imageUrl: entity.imageUrl,
    meta: [],
    issues: [],
    startCityName: null,
    endCityName: null,
    flightItineraryId: entity.payload.providerInventoryId,
    liveFlightServiceDate: null,
    liveFlightDepartureAt: null,
    liveFlightArrivalAt: null,
    liveFlightItineraryType: null,
    inventorySnapshot: null,
    metadata: {
      carrier: 'SkyJet',
    },
    createdAt: CHECKED_AT,
    updatedAt: CHECKED_AT,
    ...overrides,
  }
}

test('creates an active booking session with canonical entity, live price, and provider metadata', async () => {
  const store = createInMemoryBookingSessionStore()
  const entity = buildFlightEntity()

  const session = await createBookingSession(entity.inventoryId, {
    store,
    sessionIdFactory: () => 'session-flight',
    resolveInventoryRecordFn: async () => ({
      entity,
      checkedAt: CHECKED_AT,
      isAvailable: true,
    }),
    detectPriceDriftFn: async () => ({
      status: 'valid',
      oldPrice: {
        currency: 'USD',
        amount: 229,
      },
      newPrice: {
        currency: 'USD',
        amount: 241,
        taxes: 9,
        fees: 3,
      },
    }),
  })

  assert.ok(session)
  assert.equal(session.sessionId, 'session-flight')
  assert.equal(session.status, 'active')
  assert.equal(session.inventoryId, entity.inventoryId)
  assert.equal(session.entity.inventoryId, entity.inventoryId)
  assert.equal(session.price.amount, 241)
  assert.equal(session.providerMetadata.carrier, 'SJ')
  assert.equal(session.providerMetadata.flightNumber, '120')
  assert.equal(session.providerMetadata.fareCode, 'basic')
  assert.equal(validateBookingSession(session, { now: CHECKED_AT }), true)

  const stored = await getBookingSession('session-flight', { store, now: CHECKED_AT })
  assert.deepEqual(stored, session)
})

test('keeps canonical flight fallback tokens available for session metadata when the UI flight number is hidden', async () => {
  const store = createInMemoryBookingSessionStore()
  const entity = toBookableEntityFromSearchEntity(
    toFlightSearchEntity(
      {
        itineraryId: 321,
        airline: 'SkyJet',
        airlineCode: 'SJ',
        flightNumber: null,
        serviceDate: '2026-04-01',
        origin: 'Denver',
        destination: 'Seattle',
        originCode: 'DEN',
        destinationCode: 'SEA',
        stops: 0,
        duration: '3h 2m',
        cabinClass: 'economy',
        fareCode: 'basic',
        price: 229,
        currency: 'USD',
      },
      {
        departDate: '2026-04-01',
        canonicalFlightNumber: '321',
        priceAmountCents: 22900,
        snapshotTimestamp: CHECKED_AT,
      },
    ),
  ) as FlightBookableEntity

  assert.equal(entity.bookingContext.flightNumber, null)

  const session = await createBookingSession(entity.inventoryId, {
    store,
    sessionIdFactory: () => 'session-flight-fallback',
    resolveInventoryRecordFn: async () => ({
      entity,
      checkedAt: CHECKED_AT,
      isAvailable: true,
    }),
    detectPriceDriftFn: async () => ({
      status: 'valid',
      oldPrice: {
        currency: 'USD',
        amount: 229,
      },
      newPrice: {
        currency: 'USD',
        amount: 229,
      },
    }),
  })

  assert.ok(session)
  assert.equal(session.providerMetadata.flightNumber, '321')
  assert.equal(validateBookingSession(session, { now: CHECKED_AT }), true)
})

test('returns null when inventory cannot be resolved or is unavailable', async () => {
  const store = createInMemoryBookingSessionStore()
  const entity = buildFlightEntity()

  const missing = await createBookingSession(entity.inventoryId, {
    store,
    resolveInventoryRecordFn: async () => null,
    detectPriceDriftFn: async () => ({
      status: 'valid',
      oldPrice: null,
      newPrice: {
        currency: 'USD',
        amount: 241,
      },
    }),
  })

  assert.equal(missing, null)

  const unavailable = await createBookingSession(entity.inventoryId, {
    store,
    resolveInventoryRecordFn: async () => ({
      entity,
      checkedAt: CHECKED_AT,
      isAvailable: false,
    }),
    detectPriceDriftFn: async () => ({
      status: 'valid',
      oldPrice: null,
      newPrice: {
        currency: 'USD',
        amount: 241,
      },
    }),
  })

  assert.equal(unavailable, null)
})

test('fails closed when live pricing reports drift or throws', async () => {
  const store = createInMemoryBookingSessionStore()
  const entity = buildFlightEntity()

  const drifted = await createBookingSession(entity.inventoryId, {
    store,
    resolveInventoryRecordFn: async () => ({
      entity,
      checkedAt: CHECKED_AT,
      isAvailable: true,
    }),
    detectPriceDriftFn: async () => ({
      status: 'price_changed',
      oldPrice: {
        currency: 'USD',
        amount: 229,
      },
      newPrice: {
        currency: 'USD',
        amount: 259,
      },
    }),
  })

  assert.equal(drifted, null)

  const failed = await createBookingSession(entity.inventoryId, {
    store,
    resolveInventoryRecordFn: async () => ({
      entity,
      checkedAt: CHECKED_AT,
      isAvailable: true,
    }),
    detectPriceDriftFn: async () => {
      throw new Error('provider timeout')
    },
  })

  assert.equal(failed, null)
})

test('expires sessions on retrieval once the lifecycle window has elapsed', async () => {
  const store = createInMemoryBookingSessionStore()
  const entity = buildFlightEntity()

  const session = await createBookingSession(entity.inventoryId, {
    store,
    sessionIdFactory: () => 'session-expiring',
    ttlMs: 60_000,
    resolveInventoryRecordFn: async () => ({
      entity,
      checkedAt: CHECKED_AT,
      isAvailable: true,
    }),
    detectPriceDriftFn: async () => ({
      status: 'valid',
      oldPrice: {
        currency: 'USD',
        amount: 229,
      },
      newPrice: {
        currency: 'USD',
        amount: 241,
      },
    }),
  })

  assert.ok(session)

  const activeRead = await getBookingSession('session-expiring', {
    store,
    now: '2026-03-13T18:30:30.000Z',
  })
  assert.equal(activeRead?.status, 'active')

  const expiredRead = await getBookingSession('session-expiring', {
    store,
    now: '2026-03-13T18:31:30.000Z',
  })
  assert.equal(expiredRead, null)

  const expiredSession = await getBookingSession('session-expiring', {
    store,
    includeInactive: true,
    now: '2026-03-13T18:31:30.000Z',
  })
  assert.equal(expiredSession?.status, 'expired')
})

test('supports explicit invalidation and hides invalid sessions from active reads', async () => {
  const store = createInMemoryBookingSessionStore()
  const entity = buildFlightEntity()

  const session = await createBookingSession(entity.inventoryId, {
    store,
    sessionIdFactory: () => 'session-invalid',
    resolveInventoryRecordFn: async () => ({
      entity,
      checkedAt: CHECKED_AT,
      isAvailable: true,
    }),
    detectPriceDriftFn: async () => ({
      status: 'valid',
      oldPrice: {
        currency: 'USD',
        amount: 229,
      },
      newPrice: {
        currency: 'USD',
        amount: 241,
      },
    }),
  })

  assert.ok(session)

  const invalidated = await invalidateBookingSession('session-invalid', { store })
  assert.equal(invalidated?.status, 'invalid')

  const activeRead = await getBookingSession('session-invalid', { store })
  assert.equal(activeRead, null)

  const inactiveRead = await getBookingSession('session-invalid', {
    store,
    includeInactive: true,
  })
  assert.equal(inactiveRead?.status, 'invalid')
})

test('creates separate booking sessions for several flights in one store', async () => {
  const store = createInMemoryBookingSessionStore()
  const entities = [
    buildFlightEntity(),
    buildFlightEntity({ itineraryId: 322, flightNumber: '455' }),
  ]

  for (const [index, entity] of entities.entries()) {
    const session = await createBookingSession(entity.inventoryId, {
      store,
      sessionIdFactory: () => `session-${entity.vertical}-${index}`,
      resolveInventoryRecordFn: async () => ({
        entity,
        checkedAt: CHECKED_AT,
        isAvailable: true,
      }),
      detectPriceDriftFn: async () => ({
        status: 'valid',
        oldPrice:
          entity.price.amountCents != null && entity.price.currency
            ? {
                currency: entity.price.currency,
                amount: entity.price.amountCents / 100,
              }
            : null,
        newPrice: {
          currency: entity.price.currency || 'USD',
          amount: (entity.price.amountCents || 0) / 100,
        },
      }),
    })

    assert.ok(session)
    assert.equal(session.vertical, entity.vertical)
    assert.equal(session.inventoryId, entity.inventoryId)
    assert.equal(session.status, 'active')
  }

  assert.notEqual(entities[0].inventoryId, entities[1].inventoryId)
  assert.equal(
    (await getBookingSession('session-flight-0', { store, now: CHECKED_AT }))?.inventoryId,
    entities[0].inventoryId,
  )
  assert.equal(
    (await getBookingSession('session-flight-1', { store, now: CHECKED_AT }))?.inventoryId,
    entities[1].inventoryId,
  )
})

test('creates a booking session from a trip item reference and preserves trip source details', async () => {
  const store = createInMemoryBookingSessionStore()
  const entity = buildFlightEntity()
  const tripItem = buildFlightTripItem()
  let snapshotAmount: number | null = null

  const session = await createBookingSessionFromTripItem(tripItem, {
    store,
    sessionIdFactory: () => 'session-trip-item',
    resolveInventoryRecordFn: async (input) => {
      assert.equal(input.providerInventoryId, tripItem.flightItineraryId)

      return {
        entity,
        checkedAt: CHECKED_AT,
        isAvailable: true,
      }
    },
    detectPriceDriftFn: async (_inventoryId, oldPrice) => {
      snapshotAmount = oldPrice.amount

      return {
        status: 'valid',
        oldPrice,
        newPrice: {
          currency: 'USD',
          amount: 241,
        },
      }
    },
  })

  assert.equal(snapshotAmount, 229)
  assert.ok(session)
  assert.equal(session.source, 'trip_item')
  assert.equal(session.tripItemId, tripItem.id)
})

test('rejects sessions whose provider handoff metadata is incomplete', () => {
  const session = buildBookingSession({
    entity: buildFlightEntity(),
    price: {
      currency: 'USD',
      amount: 229,
    },
    createdAt: CHECKED_AT,
  })

  assert.ok(session)
  assert.equal(validateBookingSession(session, { now: CHECKED_AT }), true)

  assert.equal(
    validateBookingSession(
      {
        ...session,
        providerMetadata: {
          ...session.providerMetadata,
          carrier: null,
        },
      },
      { now: CHECKED_AT },
    ),
    false,
  )
  assert.equal(
    validateBookingSession(
      {
        ...session,
        providerMetadata: {},
      },
      { now: CHECKED_AT },
    ),
    false,
  )
})
