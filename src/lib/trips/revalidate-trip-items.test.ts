import assert from 'node:assert/strict'
import test from 'node:test'

type TripItemRevalidationResolver =
  import('./revalidate-trip-items.ts').TripItemRevalidationResolver

const inventoryIdModule: typeof import('../inventory/inventory-id.ts') = await import(
  new URL('../inventory/inventory-id.ts', import.meta.url).href
)
const revalidationModule: typeof import('./revalidate-trip-items.ts') = await import(
  new URL('./revalidate-trip-items.ts', import.meta.url).href
)

const { buildFlightInventoryId } = inventoryIdModule

const {
  buildTripItemRevalidationIssue,
  getTripItemRevalidationStatus,
  revalidateTripItem,
  revalidateTripItems,
} = revalidationModule

const buildResolver = (
  overrides: Partial<TripItemRevalidationResolver> = {},
): TripItemRevalidationResolver => ({
  flight: async () => null,
  ...overrides,
})

const buildInventoryId = (flightNumber: string, departDate = '2026-04-01') =>
  buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber,
    departDate,
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

test('returns valid when current inventory matches the saved snapshot', async () => {
  const inventoryId = buildInventoryId('555')

  const result = await revalidateTripItem(
    {
      itemId: 42,
      itemType: 'flight',
      title: 'Delta 555',
      inventoryId,
      snapshotPriceCents: 84900,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => ({
        inventoryId,
        currentPriceCents: 84900,
        currentCurrencyCode: 'USD',
        isAvailable: true,
      }),
    },
    {
      checkedAt: '2026-03-12T20:15:00.000Z',
    },
  )

  assert.equal(result.status, 'valid')
  assert.equal(result.message, 'Delta 555 still matches the saved inventory snapshot.')
  assert.equal(result.currentPriceCents, 84900)
  assert.equal(result.currentCurrencyCode, 'USD')
  assert.equal(result.isAvailable, true)
  assert.equal(result.checkedAt, '2026-03-12T20:15:00.000Z')
  assert.deepEqual(result.issues, [])
})

test('surfaces price and currency drift as a normalized price_changed result', async () => {
  const inventoryId = buildInventoryId('123')

  const result = await revalidateTripItem(
    {
      itemId: 7,
      itemType: 'flight',
      title: 'Delta 123',
      inventoryId,
      snapshotPriceCents: 39900,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => ({
        inventoryId,
        currentPriceCents: 44900,
        currentCurrencyCode: 'EUR',
        isAvailable: true,
      }),
    },
  )

  assert.equal(result.status, 'price_changed')
  assert.deepEqual(
    result.issues.map((issue) => issue.code),
    ['currency_changed', 'price_changed'],
  )
})

test('marks missing inventory as unavailable', async () => {
  const result = await revalidateTripItem(
    {
      itemId: 12,
      itemType: 'flight',
      title: 'Missing Flight',
      inventoryId: buildInventoryId('999'),
      snapshotPriceCents: 59900,
      snapshotCurrencyCode: 'USD',
    },
    buildResolver(),
  )

  assert.equal(result.status, 'unavailable')
  assert.deepEqual(result.issues.map((issue) => issue.code), ['inventory_missing'])
})

test('marks unavailable inventory as sold out', async () => {
  const inventoryId = buildInventoryId('210')

  const result = await revalidateTripItem(
    {
      itemId: 21,
      itemType: 'flight',
      title: 'Sold Out Flight',
      inventoryId,
      snapshotPriceCents: 26800,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => ({
        inventoryId,
        currentPriceCents: 26800,
        currentCurrencyCode: 'USD',
        isAvailable: false,
      }),
    },
  )

  assert.equal(result.status, 'unavailable')
  assert.deepEqual(result.issues.map((issue) => issue.code), ['sold_out'])
})

test('raises inventory_mismatch when the resolved inventory is a different flight', async () => {
  const result = await revalidateTripItem(
    {
      itemId: 88,
      itemType: 'flight',
      title: 'Swapped Flight',
      inventoryId: buildInventoryId('123'),
      snapshotPriceCents: 100,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => ({
        inventoryId: buildInventoryId('456'),
        currentPriceCents: 100,
        currentCurrencyCode: 'USD',
        isAvailable: true,
      }),
    },
  )

  assert.equal(result.status, 'unavailable')
  assert.deepEqual(result.issues.map((issue) => issue.code), ['inventory_mismatch'])
})

test('raises snapshot_incomplete for malformed snapshot data', async () => {
  const result = await revalidateTripItem(
    {
      itemId: 99,
      itemType: 'flight',
      title: 'Incomplete Snapshot',
      inventoryId: 'flight:bad',
      snapshotPriceCents: null,
      snapshotCurrencyCode: null,
    },
    buildResolver(),
  )

  assert.equal(result.status, 'error')
  assert.deepEqual(result.issues.map((issue) => issue.code), ['snapshot_incomplete'])
})

test('reports a stored inventory id it cannot parse without calling the resolver', async () => {
  let resolverCalls = 0

  const result = await revalidateTripItem(
    {
      itemId: 100,
      itemType: 'flight',
      title: 'Stored Before Flights Only',
      inventoryId: 'hotel:555:2026-04-01:2026-04-05:king-room:2',
      snapshotPriceCents: 40000,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => {
        resolverCalls += 1
        return null
      },
    },
  )

  assert.equal(resolverCalls, 0)
  assert.equal(result.status, 'error')
  assert.deepEqual(result.issues.map((issue) => issue.code), ['snapshot_incomplete'])
})

test('returns a controlled error status when the provider lookup throws', async () => {
  const result = await revalidateTripItem(
    {
      itemId: 52,
      itemType: 'flight',
      title: 'Retry Later Flight',
      inventoryId: buildInventoryId('520'),
      snapshotPriceCents: 40000,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => {
        throw new Error('provider timeout')
      },
    },
  )

  assert.equal(result.status, 'error')
  assert.deepEqual(result.issues.map((issue) => issue.code), ['revalidation_failed'])
})

test('treats live pricing drift lookup failures as temporary revalidation errors', async () => {
  const inventoryId = buildInventoryId('530')

  const result = await revalidateTripItem(
    {
      itemId: 53,
      itemType: 'flight',
      title: 'Live Drift Flight',
      inventoryId,
      snapshotPriceCents: 40000,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => ({
        inventoryId,
        currentPriceCents: null,
        currentCurrencyCode: null,
        isAvailable: true,
        priceDriftStatus: 'unavailable',
      }),
    },
  )

  assert.equal(result.status, 'error')
  assert.deepEqual(result.issues.map((issue) => issue.code), ['inventory_unavailable'])
})

test('uses the shared price drift status to avoid false positives from rounding noise', async () => {
  const inventoryId = buildInventoryId('540')

  const result = await revalidateTripItem(
    {
      itemId: 54,
      itemType: 'flight',
      title: 'Rounded Flight',
      inventoryId,
      snapshotPriceCents: 18900,
      snapshotCurrencyCode: 'USD',
    },
    {
      flight: async () => ({
        inventoryId,
        currentPriceCents: 18901,
        currentCurrencyCode: 'USD',
        isAvailable: true,
        priceDriftStatus: 'valid',
      }),
    },
  )

  assert.equal(result.status, 'valid')
  assert.deepEqual(result.issues, [])
})

test('detects current inventory identity drift as an unavailable item', async () => {
  const inventoryId = buildInventoryId('123')
  const movedInventoryId = buildInventoryId('123', '2026-04-02')

  const results = await revalidateTripItems(
    [
      {
        itemId: 70,
        itemType: 'flight',
        title: 'Date Drift Flight',
        inventoryId,
        snapshotPriceCents: 39900,
        snapshotCurrencyCode: 'USD',
      },
    ],
    {
      flight: async () => ({
        inventoryId: movedInventoryId,
        currentPriceCents: 39900,
        currentCurrencyCode: 'USD',
        isAvailable: true,
      }),
    },
  )

  assert.equal(results[0]?.status, 'unavailable')
  assert.deepEqual(results[0]?.issues.map((issue) => issue.code), ['date_changed'])
})

test('builds typed issues and derives the normalized revalidation status', () => {
  const warning = buildTripItemRevalidationIssue({
    code: 'price_changed',
    title: 'Price Drift Item',
  })
  const blocking = buildTripItemRevalidationIssue({
    code: 'inventory_missing',
    title: 'Missing Item',
  })

  assert.equal(warning.severity, 'warning')
  assert.equal(blocking.severity, 'blocking')
  assert.equal(getTripItemRevalidationStatus([warning]), 'price_changed')
  assert.equal(getTripItemRevalidationStatus([warning, blocking]), 'unavailable')
})
