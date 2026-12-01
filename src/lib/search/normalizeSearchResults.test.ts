import assert from 'node:assert/strict'
import test from 'node:test'

const inventoryIdModule: typeof import('../inventory/inventory-id.ts') = await import(
  new URL('../inventory/inventory-id.ts', import.meta.url).href
)
const cacheModule: typeof import('./search-cache.ts') = await import(
  new URL('./search-cache.ts', import.meta.url).href
)
const searchEntityModule: typeof import('./search-entity.ts') = await import(
  new URL('./search-entity.ts', import.meta.url).href
)
const normalizeModule: typeof import('./normalizeSearchResults.ts') = await import(
  new URL('./normalizeSearchResults.ts', import.meta.url).href
)
const routingModule: typeof import('../entities/routing.ts') = await import(
  new URL('../entities/routing.ts', import.meta.url).href
)
const flightConstantsModule: typeof import('../providers/flight/constants.ts') = await import(
  new URL('../providers/flight/constants.ts', import.meta.url).href
)

const { buildFlightInventoryId } = inventoryIdModule
const { getCachedResults, getSearchCacheKey, setCachedResults, clearSearchCache } = cacheModule
const { toBookableEntity } = searchEntityModule
const { normalizeSearchResults } = normalizeModule
const { buildFlightEntityHref } = routingModule
const { FLIGHT_PROVIDER_NAME } = flightConstantsModule

test.beforeEach(() => {
  clearSearchCache()
})

const buildFlightOffer = (
  overrides: Partial<import('../providers/flight/flightProviderClient.ts').FlightProviderRawOffer> = {},
): import('../providers/flight/flightProviderClient.ts').FlightProviderRawOffer => ({
  itineraryId: 321,
  airlineName: 'Delta',
  airlineCode: 'DL',
  itineraryType: 'one-way',
  serviceDate: '2026-04-01',
  requestedServiceDate: '2026-04-01',
  originCode: 'JFK',
  destinationCode: 'LAX',
  departureAt: '2026-04-01T14:00:00.000Z',
  arrivalAt: '2026-04-01T20:05:00.000Z',
  flightNumber: '123',
  stops: 0,
  durationMinutes: 365,
  cabinClass: 'economy',
  fareCode: 'standard',
  priceAmountCents: 39900,
  currencyCode: 'USD',
  refundable: false,
  changeable: true,
  checkedBagsIncluded: 1,
  seatsRemaining: 4,
  freshnessTimestamp: '2026-03-13T20:00:00.000Z',
  segments: [
    {
      segmentOrder: 0,
      marketingCarrier: 'Delta',
      marketingCarrierCode: 'DL',
      operatingCarrier: 'Delta',
      operatingCarrierCode: 'DL',
      flightNumber: '123',
      originCode: 'JFK',
      destinationCode: 'LAX',
      departureAt: '2026-04-01T14:00:00.000Z',
      arrivalAt: '2026-04-01T20:05:00.000Z',
      durationMinutes: 365,
    },
  ],
  ...overrides,
})

const flightSearchParams = {
  vertical: 'flight' as const,
  origin: 'JFK',
  destination: 'LAX',
  departDate: '2026-04-01',
  passengers: 1,
}

test('routes raw provider offers into canonical flight entities', () => {
  const flightResults = normalizeSearchResults('flight', [buildFlightOffer()], flightSearchParams, {
    providerName: FLIGHT_PROVIDER_NAME,
  })

  assert.equal(flightResults.length, 1)
  assert.equal(
    flightResults[0]?.inventoryId,
    buildFlightInventoryId({
      airlineCode: 'DL',
      flightNumber: '123',
      departDate: '2026-04-01',
      originCode: 'JFK',
      destinationCode: 'LAX',
    }),
  )
  assert.equal(flightResults[0]?.href, buildFlightEntityHref(flightResults[0]!))
  assert.deepEqual(flightResults[0]?.bookableSnapshot, toBookableEntity(flightResults[0]!))
})

test('remains deterministic and cache-safe across repeated normalizations', () => {
  const first = normalizeSearchResults('flight', [buildFlightOffer()], flightSearchParams, {
    providerName: FLIGHT_PROVIDER_NAME,
  })
  const second = normalizeSearchResults('flight', [buildFlightOffer()], flightSearchParams, {
    providerName: FLIGHT_PROVIDER_NAME,
  })

  assert.deepEqual(first, second)

  const cacheParams = {
    origin: 'JFK',
    destination: 'LAX',
    departDate: '2026-04-01',
    passengers: 1,
  }
  const cacheKey = getSearchCacheKey('flight', cacheParams)
  setCachedResults('flight', cacheKey, cacheParams, first)

  assert.deepEqual(getCachedResults<typeof first>(cacheKey), first)
})

test('drops malformed results and de-duplicates canonical inventory ids in provider order', () => {
  const results = normalizeSearchResults(
    'flight',
    [
      buildFlightOffer(),
      null,
      { airlineCode: 'DL', itineraryId: 321 },
      buildFlightOffer({
        airlineName: 'Different airline name that should lose to the first canonical entity',
      }),
    ],
    flightSearchParams,
    {
      providerName: FLIGHT_PROVIDER_NAME,
    },
  )

  assert.equal(results.length, 1)
  assert.equal(results[0]?.metadata.carrier, 'Delta')
  assert.equal(results[0]?.payload.providerInventoryId, 321)
})
