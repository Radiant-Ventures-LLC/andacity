import assert from 'node:assert/strict'
import test from 'node:test'

const inventoryIdModule: typeof import('./inventory-id.ts') = await import(
  new URL('./inventory-id.ts', import.meta.url).href
)
const searchEntityModule: typeof import('../search/search-entity.ts') = await import(
  new URL('../search/search-entity.ts', import.meta.url).href
)
const bookableEntityModule: typeof import('../booking/bookable-entity.ts') = await import(
  new URL('../booking/bookable-entity.ts', import.meta.url).href
)
const providerRegistryModule: typeof import('../providers/providerRegistry.ts') = await import(
  new URL('../providers/providerRegistry.ts', import.meta.url).href
)
const resolveInventoryModule: typeof import('./resolveInventory.ts') = await import(
  new URL('./resolveInventory.ts', import.meta.url).href
)

const { buildFlightInventoryId, parseInventoryId } = inventoryIdModule

const { toFlightSearchEntity } = searchEntityModule

const { toBookableEntityFromSearchEntity } = bookableEntityModule
const {
  clearProviderRegistry,
  getProvider,
  registerProvider,
  resetProviderRegistry,
} = providerRegistryModule
const {
  resolveInventory,
  resolveInventoryRecord,
  resolveInventoryWithSnapshot,
} = resolveInventoryModule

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

const buildInventoryId = () =>
  buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '123',
    departDate: '2026-04-01',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })

test('returns null for malformed or non-canonical inventory ids', async () => {
  assert.equal(await resolveInventory('flight:DL:123'), null)
  assert.equal(await resolveInventory('not-canonical'), null)
})

test('treats inventory ids from retired verticals as unrecognised', async () => {
  const unrecognised = parseInventoryId('cruise:555:2026-04-01')
  const retiredIds = [
    'hotel:555:2026-04-01:2026-04-05:suite:2',
    'hotel:expedia:v1.555.2026-04-01.2026-04-05.suite.2.standard-rate.room-only.standard-cancel.offer',
    'car:44:2026-04-01T10-00:2026-04-05T10-00:suv',
  ]

  assert.equal(unrecognised, null)

  for (const inventoryId of retiredIds) {
    assert.equal(parseInventoryId(inventoryId), unrecognised)
    assert.equal(await resolveInventory(inventoryId), null)
    assert.equal(
      await resolveInventoryWithSnapshot({
        inventoryId,
        snapshot: { inventoryId, priceCents: 18900, currencyCode: 'USD' },
      }),
      null,
    )
  }
})

test('routes flight inventory resolution through the flight provider resolver', async () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: 'DL',
    flightNumber: '123',
    departDate: '2026-04-01',
    originCode: 'JFK',
    destinationCode: 'LAX',
  })
  let flightCalls = 0

  const record = await resolveInventoryRecord(
    {
      inventoryId,
      providerInventoryId: 321,
      checkedAt: '2026-03-13T20:00:00.000Z',
    },
    {
      resolvers: {
        flight: async (input) => {
          flightCalls += 1
          assert.equal(input.providerInventoryId, 321)
          return {
            entity: buildFlightEntity(),
            checkedAt: '2026-03-13T20:00:00.000Z',
            isAvailable: true,
          }
        },
      },
    },
  )

  assert.equal(flightCalls, 1)
  assert.equal(record?.entity.vertical, 'flight')
})

test('computes snapshot validation statuses for valid, price-changed, and unavailable inventory', async () => {
  const inventoryId = buildInventoryId()
  const entity = buildFlightEntity()

  const valid = await resolveInventoryWithSnapshot(
    {
      inventoryId,
      checkedAt: '2026-03-13T20:00:00.000Z',
      snapshot: {
        inventoryId,
        priceCents: 39900,
        currencyCode: 'USD',
      },
    },
    {
      resolvers: {
        flight: async () => ({
          entity,
          checkedAt: '2026-03-13T20:00:00.000Z',
          isAvailable: true,
        }),
      },
    },
  )

  const priceChanged = await resolveInventoryWithSnapshot(
    {
      inventoryId,
      checkedAt: '2026-03-13T20:00:00.000Z',
      snapshot: {
        inventoryId,
        priceCents: 37900,
        currencyCode: 'USD',
      },
    },
    {
      resolvers: {
        flight: async () => ({
          entity,
          checkedAt: '2026-03-13T20:00:00.000Z',
          isAvailable: true,
        }),
      },
    },
  )

  const unavailable = await resolveInventoryWithSnapshot(
    {
      inventoryId,
      checkedAt: '2026-03-13T20:00:00.000Z',
      snapshot: {
        inventoryId,
        priceCents: 39900,
        currencyCode: 'USD',
      },
    },
    {
      resolvers: {
        flight: async () => ({
          entity,
          checkedAt: '2026-03-13T20:00:00.000Z',
          isAvailable: false,
        }),
      },
    },
  )

  assert.equal(valid?.snapshotStatus, 'valid')
  assert.equal(priceChanged?.snapshotStatus, 'price_changed')
  assert.equal(unavailable?.snapshotStatus, 'unavailable')
})

test('registers providers and resolves them from the provider registry', () => {
  clearProviderRegistry()

  try {
    const adapter = {
      provider: 'Mock-Flight',
      async search() {
        return []
      },
      async resolveInventory() {
        return null
      },
      async fetchPrice() {
        return null
      },
    }

    registerProvider(adapter)

    assert.equal(getProvider('mock-flight'), adapter)
    assert.equal(getProvider(' MOCK-FLIGHT '), adapter)
    assert.equal(getProvider('missing-provider'), null)
  } finally {
    resetProviderRegistry()
  }
})

test('default registry exposes the concrete flight provider and the legacy flight alias', () => {
  assert.equal(getProvider('flight-default')?.provider, 'flight-default')
  assert.equal(getProvider('flight')?.provider, 'flight')
})

test('resolveInventoryRecord uses a registered provider adapter when one is specified', async () => {
  clearProviderRegistry()

  try {
    const inventoryId = buildInventoryId()
    let adapterCalls = 0

    registerProvider({
      provider: 'mock-flight',
      async search() {
        return []
      },
      async resolveInventory() {
        return null
      },
      async fetchPrice() {
        return null
      },
      async resolveInventoryRecord(input) {
        adapterCalls += 1
        assert.equal(input.inventoryId, inventoryId)
        assert.equal(input.providerInventoryId, 321)
        assert.equal(input.checkedAt, '2026-03-13T20:00:00.000Z')

        return {
          entity: buildFlightEntity(),
          checkedAt: input.checkedAt || '2026-03-13T20:00:00.000Z',
          isAvailable: false,
        }
      },
    })

    const record = await resolveInventoryRecord({
      inventoryId,
      provider: 'mock-flight',
      providerInventoryId: 321,
      checkedAt: '2026-03-13T20:00:00.000Z',
    })

    assert.equal(adapterCalls, 1)
    assert.equal(record?.entity.vertical, 'flight')
    assert.equal(record?.isAvailable, false)
  } finally {
    resetProviderRegistry()
  }
})

test('resolveInventory delegates to the registry adapter and fails safely for unknown providers', async () => {
  clearProviderRegistry()

  try {
    const inventoryId = buildInventoryId()
    const entity = buildFlightEntity()
    let adapterCalls = 0

    registerProvider({
      provider: 'mock-resolve-only',
      async search() {
        return []
      },
      async resolveInventory(candidateInventoryId) {
        adapterCalls += 1
        assert.equal(candidateInventoryId, inventoryId)
        return entity
      },
      async fetchPrice() {
        return {
          currency: 'USD',
          amount: 399,
        }
      },
    })

    assert.equal(await resolveInventory(inventoryId, 'mock-resolve-only'), entity)
    assert.equal(adapterCalls, 1)
    assert.equal(await resolveInventory(inventoryId, 'missing-provider'), null)
  } finally {
    resetProviderRegistry()
  }
})

test('resolveInventory returns null when the requested provider cannot resolve the inventory', async () => {
  clearProviderRegistry()

  try {
    const inventoryId = buildInventoryId()
    let fallbackCalls = 0

    registerProvider({
      provider: 'mock-unmatched',
      async search() {
        return []
      },
      async resolveInventory() {
        return null
      },
      async fetchPrice() {
        return null
      },
    })
    registerProvider({
      provider: 'flight',
      async search() {
        return []
      },
      async resolveInventory() {
        fallbackCalls += 1
        return buildFlightEntity()
      },
      async fetchPrice() {
        return null
      },
    })

    assert.equal(await resolveInventory(inventoryId, 'mock-unmatched'), null)
    assert.equal(fallbackCalls, 0)
  } finally {
    resetProviderRegistry()
  }
})

test('resolveInventoryRecord falls back to the vertical resolver when the requested provider key is unregistered', async () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: 'WESTJET',
    flightNumber: '15196',
    departDate: '2026-03-19',
    originCode: 'JFK',
    destinationCode: 'IAD',
  })
  let flightCalls = 0

  const record = await resolveInventoryRecord(
    {
      inventoryId,
      provider: 'WestJet',
      providerInventoryId: 15196,
      checkedAt: '2026-03-17T06:20:14.408Z',
    },
    {
      resolvers: {
        flight: async (input) => {
          flightCalls += 1
          assert.equal(input.inventoryId, inventoryId)
          assert.equal(input.providerInventoryId, 15196)

          return {
            entity: buildFlightEntity(),
            checkedAt: input.checkedAt,
            isAvailable: true,
          }
        },
      },
    },
  )

  assert.equal(flightCalls, 1)
  assert.equal(record?.entity.vertical, 'flight')
  assert.equal(record?.isAvailable, true)
})
