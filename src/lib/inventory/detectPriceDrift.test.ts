import assert from 'node:assert/strict'
import test from 'node:test'

const inventoryIdModule: typeof import('./inventory-id.ts') = await import(
  new URL('./inventory-id.ts', import.meta.url).href
)
const detectPriceDriftModule: typeof import('./detectPriceDrift.ts') = await import(
  new URL('./detectPriceDrift.ts', import.meta.url).href
)
const bookableEntityModule: typeof import('../booking/bookable-entity.ts') = await import(
  new URL('../booking/bookable-entity.ts', import.meta.url).href
)
const searchEntityModule: typeof import('../search/search-entity.ts') = await import(
  new URL('../search/search-entity.ts', import.meta.url).href
)

const { buildFlightInventoryId } = inventoryIdModule
const { detectPriceDrift } = detectPriceDriftModule
const { toBookableEntityFromSearchEntity } = bookableEntityModule
const { toFlightSearchEntity } = searchEntityModule

const buildInventoryId = () =>
  buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '123',
    departDate: '2026-04-01',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

const buildFlightEntity = () =>
  toBookableEntityFromSearchEntity(
    toFlightSearchEntity(
      {
        itineraryId: 321,
        airline: 'Delta',
        airlineCode: 'DL',
        flightNumber: '123',
        serviceDate: '2026-04-01',
        origin: 'JFK',
        destination: 'LAX',
        originCode: 'JFK',
        destinationCode: 'LAX',
        stops: 0,
        duration: '6h 5m',
        cabinClass: 'economy',
        fareCode: 'standard',
        price: 399,
        currency: 'USD',
      },
      {
        departDate: '2026-04-01',
        priceAmountCents: 39900,
        snapshotTimestamp: '2026-03-13T18:30:00.000Z',
      },
    ),
  )

const buildProvider = (fetchPrice: () => Promise<import('~/types/pricing').PriceQuote | null>) => ({
  provider: 'flight',
  async search() {
    return []
  },
  async resolveInventory() {
    return null
  },
  fetchPrice,
})

test('returns valid when the stored snapshot matches the live provider price', async () => {
  const inventoryId = buildInventoryId()

  const result = await detectPriceDrift(
    inventoryId,
    {
      currency: 'USD',
      amount: 399,
    },
    {
      resolveInventoryFn: async () => buildFlightEntity(),
      getProviderFn: () =>
        buildProvider(async () => ({
          currency: 'USD',
          amount: 399,
        })),
    },
  )

  assert.equal(result.status, 'valid')
  assert.deepEqual(result.oldPrice, {
    currency: 'USD',
    amount: 399,
  })
  assert.deepEqual(result.newPrice, {
    currency: 'USD',
    amount: 399,
  })
})

test('returns price_changed when the provider price differs from the snapshot', async () => {
  const inventoryId = buildInventoryId()

  const result = await detectPriceDrift(
    inventoryId,
    {
      currency: 'USD',
      amount: 399,
    },
    {
      resolveInventoryFn: async () => buildFlightEntity(),
      getProviderFn: () =>
        buildProvider(async () => ({
          currency: 'USD',
          amount: 429,
        })),
    },
  )

  assert.equal(result.status, 'price_changed')
  assert.deepEqual(result.newPrice, {
    currency: 'USD',
    amount: 429,
  })
})

test('returns unavailable when the inventory no longer resolves', async () => {
  const inventoryId = buildInventoryId()

  const result = await detectPriceDrift(
    inventoryId,
    {
      currency: 'USD',
      amount: 399,
    },
    {
      resolveInventoryFn: async () => null,
      getProviderFn: () =>
        buildProvider(async () => ({
          currency: 'USD',
          amount: 399,
        })),
    },
  )

  assert.equal(result.status, 'unavailable')
  assert.equal(result.newPrice, null)
})

test('returns unavailable for an inventory id from a retired vertical', async () => {
  let resolveCalls = 0

  const result = await detectPriceDrift(
    'hotel:555:2026-04-01:2026-04-05:suite:2',
    {
      currency: 'USD',
      amount: 189,
    },
    {
      resolveInventoryFn: async () => {
        resolveCalls += 1
        return buildFlightEntity()
      },
      getProviderFn: () =>
        buildProvider(async () => ({
          currency: 'USD',
          amount: 189,
        })),
    },
  )

  assert.equal(result.status, 'unavailable')
  assert.equal(result.newPrice, null)
  assert.equal(resolveCalls, 0)
})

test('fails safely when inventory resolution throws', async () => {
  const inventoryId = buildInventoryId()

  const result = await detectPriceDrift(
    inventoryId,
    {
      currency: 'USD',
      amount: 399,
    },
    {
      resolveInventoryFn: async () => {
        throw new Error('resolver timeout')
      },
      getProviderFn: () =>
        buildProvider(async () => ({
          currency: 'USD',
          amount: 399,
        })),
    },
  )

  assert.equal(result.status, 'unavailable')
  assert.equal(result.newPrice, null)
})

test('fails safely when the provider price lookup throws', async () => {
  const inventoryId = buildInventoryId()

  const result = await detectPriceDrift(
    inventoryId,
    {
      currency: 'USD',
      amount: 399,
    },
    {
      resolveInventoryFn: async () => buildFlightEntity(),
      getProviderFn: () =>
        buildProvider(async () => {
          throw new Error('provider timeout')
        }),
    },
  )

  assert.equal(result.status, 'unavailable')
  assert.equal(result.newPrice, null)
})

test('tolerates small rounding noise without flagging a price change', async () => {
  const inventoryId = buildInventoryId()

  const result = await detectPriceDrift(
    inventoryId,
    {
      currency: 'USD',
      amount: 399,
    },
    {
      resolveInventoryFn: async () => buildFlightEntity(),
      getProviderFn: () =>
        buildProvider(async () => ({
          currency: 'USD',
          amount: 399.01,
        })),
    },
  )

  assert.equal(result.status, 'valid')
})
