import assert from 'node:assert/strict'
import test from 'node:test'

const inventoryIdModule: typeof import('../inventory/inventory-id.ts') = await import(
  new URL('../inventory/inventory-id.ts', import.meta.url).href
)
const bookableEntityModule: typeof import('../booking/bookable-entity.ts') = await import(
  new URL('../booking/bookable-entity.ts', import.meta.url).href
)
const persistenceSnapshotModule: typeof import('./trip-persistence-snapshot.ts') = await import(
  new URL('./trip-persistence-snapshot.ts', import.meta.url).href
)

const { buildFlightInventoryId } = inventoryIdModule
const { toBookableEntityFromTripCandidate } = bookableEntityModule
const {
  buildFlightTripItemAvailabilitySnapshot,
  buildTripItemInventorySnapshotModel,
  normalizeStoredTripItemAvailabilitySnapshot,
} = persistenceSnapshotModule

test('builds a persisted trip item inventory snapshot model from canonical bookable data', () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '555',
    departDate: '2026-05-12',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

  const bookableEntity = toBookableEntityFromTripCandidate(
    {
      itemType: 'flight',
      inventoryId,
      providerInventoryId: 555,
      startDate: '2026-05-12',
      endDate: '2026-05-12',
      priceCents: 124900,
      currencyCode: 'USD',
      title: 'Delta 555',
      subtitle: 'New York → Los Angeles',
      meta: ['Nonstop', 'Economy'],
      metadata: {
        cabinClass: 'economy',
        fareCode: 'standard',
      },
    },
    {
      source: 'trip_item',
      snapshotTimestamp: '2026-03-16T18:30:00.000Z',
    },
  )

  const snapshot = buildTripItemInventorySnapshotModel({
    id: 42,
    itemType: 'flight',
    inventoryId,
    providerInventoryId: 555,
    bookableEntity,
    availabilitySnapshot: {
      snapshotTimestamp: '2026-03-16T18:30:00.000Z',
      serviceDate: '2026-05-12',
      departureAt: '2026-05-12T13:05:00.000Z',
      arrivalAt: '2026-05-12T19:20:00.000Z',
      seatsRemaining: 7,
      itineraryType: 'one-way',
    },
  })

  assert.equal(snapshot?.id, 42)
  assert.equal(snapshot?.providerInventoryId, 555)
  assert.equal(snapshot?.bookableEntity?.inventoryId, inventoryId)
  assert.equal(snapshot?.availability?.itemType, 'flight')

  if (!snapshot || !snapshot.availability) {
    assert.fail('expected a persisted flight availability snapshot')
  }

  assert.equal(snapshot.availability.source, 'flight_inventory')
  assert.equal(snapshot.availability.serviceDate, '2026-05-12')
  assert.equal(snapshot.availability.departureAt, '2026-05-12T13:05:00.000Z')
  assert.equal(snapshot.availability.seatsRemaining, 7)
  assert.equal(snapshot.availability.itineraryType, 'one-way')
})

test('returns null for empty flight availability snapshots and rejects mismatched bookable entities', () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '777',
    departDate: '2026-06-01',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

  const emptyAvailability = buildFlightTripItemAvailabilitySnapshot({})
  assert.equal(emptyAvailability, null)

  const mismatchedEntity = toBookableEntityFromTripCandidate(
    {
      itemType: 'flight',
      inventoryId: buildFlightInventoryId({
        airlineCode: 'DL',
        flightNumber: '778',
        departDate: '2026-06-01',
        originCode: 'JFK',
        destinationCode: 'LAX',
      }),
      title: 'Wrong flight',
      currencyCode: 'USD',
    },
    {
      source: 'trip_item',
    },
  )

  const snapshot = buildTripItemInventorySnapshotModel({
    itemType: 'flight',
    inventoryId,
    providerInventoryId: 777,
    bookableEntity: mismatchedEntity,
    availabilitySnapshot: {},
  })

  assert.equal(snapshot?.providerInventoryId, 777)
  assert.equal(snapshot?.bookableEntity, null)
  assert.equal(snapshot?.availability, null)
})

test('ignores unknown fields and unknown item types in stored snapshots', () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '901',
    departDate: '2026-07-04',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

  const snapshot = buildTripItemInventorySnapshotModel({
    itemType: 'flight',
    inventoryId,
    providerInventoryId: 901,
    bookableEntity: { vertical: 'unknown', inventoryId },
    availabilitySnapshot: {
      serviceDate: '2026-07-04',
      seatsRemaining: 3,
      checkInStart: '2026-07-01',
      blockedWeekdays: [2, 4],
    },
  })

  assert.equal(snapshot?.bookableEntity, null)
  assert.deepEqual(snapshot?.availability, {
    itemType: 'flight',
    source: 'flight_inventory',
    snapshotTimestamp: null,
    serviceDate: '2026-07-04',
    departureAt: null,
    arrivalAt: null,
    seatsRemaining: 3,
    itineraryType: null,
  })

  assert.equal(
    normalizeStoredTripItemAvailabilitySnapshot('unsupported' as never, {
      snapshotTimestamp: '2026-03-16T18:30:00.000Z',
      checkInStart: '2026-07-01',
    }),
    null,
  )
})
