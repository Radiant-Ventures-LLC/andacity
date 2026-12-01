import assert from 'node:assert/strict'
import test from 'node:test'

const tripQueriesModule: typeof import('./trips.server.ts') = await import(
  new URL('./trips.server.ts', import.meta.url).href
)

const { parseTripItemCandidateInput, parseTripRollbackDraftInput } = tripQueriesModule

const FLIGHT_INVENTORY_ID = 'flight:DL:123:2026-04-01:JFK:LAX'

const buildDraftEntry = (overrides: Record<string, unknown> = {}) => ({
  id: 11,
  itemType: 'flight',
  inventoryId: FLIGHT_INVENTORY_ID,
  bookingSessionId: null,
  position: 1,
  flightItineraryId: 321,
  startCityId: 1,
  endCityId: 2,
  startDate: '2026-04-01',
  endDate: '2026-04-01',
  snapshotPriceCents: 39900,
  snapshotCurrencyCode: 'USD',
  snapshotTimestamp: '2026-03-12T18:45:00.000Z',
  title: 'Delta 123',
  subtitle: 'New York → Los Angeles',
  imageUrl: null,
  meta: ['Nonstop', 'Economy'],
  inventorySnapshot: null,
  metadata: {},
  ...overrides,
})

test('parses a rollback draft and keeps only the fields the trip model knows', () => {
  const draft = parseTripRollbackDraftInput({
    items: [
      buildDraftEntry({
        hotelId: 555,
        carInventoryId: 777,
        metadata: { carrier: 'DL', smartBundling: { gapId: 'gap-1' } },
      }),
    ],
  })

  assert.ok(draft)
  assert.equal(draft.items.length, 1)

  const [item] = draft.items
  assert.equal(item.itemType, 'flight')
  assert.equal(item.inventoryId, FLIGHT_INVENTORY_ID)
  assert.equal(item.flightItineraryId, 321)
  assert.equal(item.snapshotPriceCents, 39900)
  assert.equal('hotelId' in item, false)
  assert.equal('carInventoryId' in item, false)
  assert.deepEqual(item.metadata, { carrier: 'DL', smartBundling: { gapId: 'gap-1' } })
})

test('leaves out rollback entries with an item type it does not know', () => {
  const draft = parseTripRollbackDraftInput({
    items: [
      buildDraftEntry({ id: 11, position: 1 }),
      buildDraftEntry({
        id: 12,
        position: 2,
        itemType: 'hotel',
        inventoryId: 'hotel:555:2026-04-01:2026-04-05:king-room:2',
        hotelId: 555,
        flightItineraryId: null,
      }),
      buildDraftEntry({
        id: 13,
        position: 3,
        inventoryId: 'flight:DL:456:2026-04-05:LAX:JFK',
      }),
    ],
  })

  assert.ok(draft)
  assert.deepEqual(
    draft.items.map((item) => item.id),
    [11, 13],
  )
})

test('still rejects a rollback draft with a malformed entry', () => {
  assert.equal(parseTripRollbackDraftInput({ items: 'nope' }), null)
  assert.equal(parseTripRollbackDraftInput({ items: [null] }), null)
  assert.equal(
    parseTripRollbackDraftInput({
      items: [buildDraftEntry(), buildDraftEntry({ id: 12, snapshotCurrencyCode: '' })],
    }),
    null,
  )
  assert.equal(
    parseTripRollbackDraftInput({
      items: [buildDraftEntry({ itemType: '' })],
    }),
    null,
  )
})

test('rejects a trip item candidate with an item type it does not know', () => {
  assert.equal(
    parseTripItemCandidateInput({
      itemType: 'hotel',
      inventoryId: 'hotel:555:2026-04-01:2026-04-05:king-room:2',
    }),
    null,
  )

  const candidate = parseTripItemCandidateInput({
    itemType: 'flight',
    inventoryId: FLIGHT_INVENTORY_ID,
    priceCents: 39900,
    currencyCode: 'usd',
  })

  assert.equal(candidate?.itemType, 'flight')
  assert.equal(candidate?.inventoryId, FLIGHT_INVENTORY_ID)
  assert.equal(candidate?.currencyCode, 'USD')
})
