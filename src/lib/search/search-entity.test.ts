import assert from 'node:assert/strict'
import test from 'node:test'

const { buildFlightInventoryId } = await import(
  new URL('../inventory/inventory-id.ts', import.meta.url).href
)
const routingModule: typeof import('../entities/routing.ts') = await import(
  new URL('../entities/routing.ts', import.meta.url).href
)
const {
  isSearchEntity,
  toBookableEntity,
  toFlightSearchEntity,
} = await import(new URL('./search-entity.ts', import.meta.url).href)

const { buildFlightEntityHref } = routingModule

test('maps a flight result into a canonical search entity', () => {
  const entity = toFlightSearchEntity(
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
      snapshotTimestamp: '2026-03-12T12:00:00.000Z',
    },
  )

  assert.equal(
    entity.inventoryId,
    buildFlightInventoryId({
      airlineCode: 'DL',
      flightNumber: '123',
      departDate: '2026-04-01',
      originCode: 'JFK',
      destinationCode: 'LAX',
    }),
  )
  assert.equal(entity.vertical, 'flight')
  assert.deepEqual(entity.route, {
    origin: 'JFK',
    destination: 'LAX',
    departDate: '2026-04-01',
  })
  assert.equal(entity.metadata.stops, 1)
  assert.equal(entity.metadata.durationMinutes, 365)
  assert.equal(entity.price.amountCents, 39900)
  assert.equal(entity.price.currency, 'USD')
  assert.equal(entity.href, buildFlightEntityHref(entity))
  assert.deepEqual(entity.bookableSnapshot, toBookableEntity(entity))
  assert.ok(isSearchEntity(entity))
})

test('uses an explicit canonical flight token without leaking it into the UI payload', () => {
  const entity = toFlightSearchEntity(
    {
      itineraryId: 321,
      airline: 'WestJet',
      airlineCode: null,
      flightNumber: null,
      serviceDate: '2026-04-01',
      origin: 'New York (JFK)',
      destination: 'Los Angeles (LAX)',
      originCode: 'JFK',
      destinationCode: 'LAX',
      stops: 1,
      duration: '6h 5m',
      cabinClass: 'economy',
      fareCode: 'standard',
      price: 399,
      currency: 'usd',
    },
    {
      departDate: '2026-04-01',
      canonicalFlightNumber: '321',
      priceAmountCents: 39900,
      snapshotTimestamp: '2026-03-12T12:00:00.000Z',
    },
  )

  assert.equal(
    entity.inventoryId,
    buildFlightInventoryId({
      carrier: 'WestJet',
      flightNumber: '321',
      departDate: '2026-04-01',
      originCode: 'JFK',
      destinationCode: 'LAX',
    }),
  )
  assert.equal(entity.payload.flightNumber, null)
  assert.equal(entity.metadata.flightNumber, null)
  assert.equal(entity.title, 'WestJet')
})

test('rejects malformed canonical shapes and normalizes currency casing', () => {
  const entity = toFlightSearchEntity(
    {
      itineraryId: 42,
      airline: 'Delta',
      airlineCode: 'DL',
      flightNumber: '456',
      serviceDate: '2026-05-01',
      origin: 'Chicago (ORD)',
      destination: 'Denver (DEN)',
      originCode: 'ORD',
      destinationCode: 'DEN',
      stops: 0,
      duration: '2h 40m',
      price: 240,
      currency: 'usd',
    },
    {
      departDate: '2026-05-01',
      priceAmountCents: 24000,
    },
  )

  assert.equal(entity.price.currency, 'USD')
  assert.equal(isSearchEntity({ ...entity, inventoryId: '' }), false)
  assert.equal(
    isSearchEntity({
      ...entity,
      price: {
        ...entity.price,
        amountCents: Number.NaN,
      },
    }),
    false,
  )
  assert.equal(
    isSearchEntity({
      ...entity,
      title: '',
    }),
    false,
  )
})

test('rejects stored entities from verticals that are no longer served', () => {
  const entity = toFlightSearchEntity(
    {
      itineraryId: 42,
      airline: 'Delta',
      airlineCode: 'DL',
      flightNumber: '456',
      serviceDate: '2026-05-01',
      originCode: 'ORD',
      destinationCode: 'DEN',
      price: 240,
      currency: 'usd',
    },
    {
      departDate: '2026-05-01',
      priceAmountCents: 24000,
    },
  )

  assert.equal(
    isSearchEntity({
      ...entity,
      vertical: 'hotel',
      inventoryId: 'hotel:555:2026-04-01:2026-04-05:suite:2',
      bookableSnapshot: null,
    }),
    false,
  )
  assert.equal(
    isSearchEntity({
      ...entity,
      vertical: 'car',
      inventoryId: 'car:phx-airport:2026-04-01T10-00:2026-04-05T10-00:suv',
      bookableSnapshot: null,
    }),
    false,
  )
})
