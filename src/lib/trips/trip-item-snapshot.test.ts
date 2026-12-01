import assert from 'node:assert/strict'
import test from 'node:test'

const inventoryIdModule: typeof import('../inventory/inventory-id.ts') = await import(
  new URL('../inventory/inventory-id.ts', import.meta.url).href
)
const tripItemSnapshotModule: typeof import('./trip-item-snapshot.ts') = await import(
  new URL('./trip-item-snapshot.ts', import.meta.url).href
)

const { buildFlightInventoryId } = inventoryIdModule

const {
  TripItemSnapshotError,
  buildTripItemSnapshotMetadata,
  normalizeTripItemSnapshotCore,
} = tripItemSnapshotModule

test('normalizes a flight inventory snapshot and writes bounded metadata', () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '555',
    departDate: '2026-04-01',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

  const snapshot = normalizeTripItemSnapshotCore({
    itemType: 'flight',
    inventoryId,
    snapshotPriceCents: 84900,
    snapshotCurrencyCode: 'usd',
    snapshotTimestamp: '2026-03-12T18:45:00.000Z',
  })

  const metadata = buildTripItemSnapshotMetadata({
    itemType: 'flight',
    inventoryId,
    providerInventoryId: 555,
    metadata: {
      priceDisplay: {
        baseAmount: 212.25,
      },
      previewCurrentPriceCents: 85900,
      previewFlightServiceDate: '2026-04-01',
      fareNotes: {
        refundable: true,
      },
    },
  })

  assert.equal(snapshot.inventoryId, inventoryId)
  assert.equal(snapshot.snapshotPriceCents, 84900)
  assert.equal(snapshot.snapshotCurrencyCode, 'USD')
  assert.equal(snapshot.snapshotTimestamp, '2026-03-12T18:45:00.000Z')
  assert.equal(metadata.providerInventoryId, 555)
  assert.equal(metadata.carrier, 'DL')
  assert.equal(metadata.flightNumber, '555')
  assert.equal(metadata.serviceDate, '2026-04-01')
  assert.deepEqual(metadata.priceDisplay, {
    baseAmount: 212.25,
  })
  assert.deepEqual(metadata.fareNotes, {
    refundable: true,
  })
  assert.equal('previewCurrentPriceCents' in metadata, false)
  assert.equal('previewFlightServiceDate' in metadata, false)
})

test('writes normalized flight metadata from the canonical inventory id', () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '123',
    departDate: '2026-04-01',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

  const metadata = buildTripItemSnapshotMetadata({
    itemType: 'flight',
    inventoryId,
    metadata: {
      itineraryType: 'one-way',
    },
  })

  assert.equal(metadata.carrier, 'DL')
  assert.equal(metadata.flightNumber, '123')
  assert.equal(metadata.origin, 'JFK')
  assert.equal(metadata.destination, 'LAX')
  assert.equal(metadata.serviceDate, '2026-04-01')
  assert.equal(metadata.itineraryType, 'one-way')
})

test('rejects missing, non-canonical and unsupported inventory ids', () => {
  assert.throws(
    () =>
      normalizeTripItemSnapshotCore({
        itemType: 'flight',
        inventoryId: '',
        snapshotPriceCents: 100,
        snapshotCurrencyCode: 'USD',
      }),
    (error: unknown) =>
      error instanceof TripItemSnapshotError &&
      error.message === 'Trip item inventoryId is required.',
  )

  assert.throws(
    () =>
      normalizeTripItemSnapshotCore({
        itemType: 'flight',
        inventoryId: '777',
        snapshotPriceCents: 100,
        snapshotCurrencyCode: 'USD',
      }),
    (error: unknown) =>
      error instanceof TripItemSnapshotError &&
      error.message === 'Trip item inventoryId "777" is not a canonical inventory ID.',
  )

  const storedLegacyInventoryId = 'hotel:555:2026-04-01:2026-04-05:king-room:2'

  assert.throws(
    () =>
      normalizeTripItemSnapshotCore({
        itemType: 'flight',
        inventoryId: storedLegacyInventoryId,
        snapshotPriceCents: 100,
        snapshotCurrencyCode: 'USD',
      }),
    (error: unknown) =>
      error instanceof TripItemSnapshotError &&
      error.message ===
        `Trip item inventoryId "${storedLegacyInventoryId}" is not a canonical inventory ID.`,
  )
})
