import assert from 'node:assert/strict'
import test from 'node:test'

import type { ProviderAdapter } from '~/lib/providers/providerAdapter'
import type { CanonicalLocation } from '~/types/location'

const cacheModule: typeof import('~/lib/search/search-cache.ts') = await import(
  new URL('../../lib/search/search-cache.ts', import.meta.url).href
)
const helperModule: typeof import('./searchResultsApi.ts') = await import(
  new URL('./searchResultsApi.ts', import.meta.url).href
)
const searchEntityModule: typeof import('~/lib/search/search-entity.ts') = await import(
  new URL('../../lib/search/search-entity.ts', import.meta.url).href
)
const searchServiceModule: typeof import('./searchService.ts') = await import(
  new URL('./searchService.ts', import.meta.url).href
)

const { clearSearchCache } = cacheModule
const { loadIncrementalSearchResultsApiResponse, loadSearchResultsApiResponse } = helperModule
const { toFlightSearchEntity } = searchEntityModule
const {
  SearchExecutionError,
  clearIncrementalSearchSessions,
  executeSearchRequest,
  getIncrementalSearchSnapshot,
} = searchServiceModule

test.beforeEach(() => {
  clearSearchCache()
  clearIncrementalSearchSessions()
})

const buildAirportLocation = (
  airportCode = 'LAX',
  citySlug = 'los-angeles-ca-us',
  cityName = 'Los Angeles',
): CanonicalLocation => ({
  locationId: `airport:${airportCode}`,
  searchSlug: airportCode.toLowerCase(),
  kind: 'airport',
  cityId: 1,
  airportId: 1,
  regionId: 1,
  citySlug,
  cityName,
  airportName: `${cityName} International Airport`,
  airportCode,
  primaryAirportCode: airportCode,
  stateOrProvinceName: citySlug.includes('fl') ? 'Florida' : 'California',
  stateOrProvinceCode: citySlug.includes('fl') ? 'FL' : 'CA',
  countryName: 'United States',
  countryCode: 'US',
  displayName: `${cityName} International Airport (${airportCode})`,
})

const buildFlightEntity = () =>
  toFlightSearchEntity(
    {
      itineraryId: 732,
      airline: 'Delta',
      airlineCode: 'DL',
      flightNumber: '432',
      serviceDate: '2026-05-10',
      origin: 'Orlando (ORL)',
      destination: 'Los Angeles (LAX)',
      originCode: 'ORL',
      destinationCode: 'LAX',
      stops: 0,
      duration: '5h 37m',
      cabinClass: 'economy',
      fareCode: 'Y',
      price: 318,
      currency: 'usd',
    },
    {
      departDate: '2026-05-10',
      priceAmountCents: 31800,
      snapshotTimestamp: '2026-03-14T12:00:00.000Z',
    },
  )

const withSearchService = (
  provider: ProviderAdapter,
  resolveLocationBySearchSlug: (searchSlug: string) => Promise<CanonicalLocation | null>,
) => ({
  executeSearchRequest: (request: Parameters<typeof executeSearchRequest>[0]) =>
    executeSearchRequest(request, {
      getProvider: () => provider,
      resolveLocationBySearchSlug,
    }),
})

const withSearchProviders = (
  providers: ProviderAdapter[],
  resolveLocationBySearchSlug: (searchSlug: string) => Promise<CanonicalLocation | null>,
) => ({
  executeSearchRequest: (request: Parameters<typeof executeSearchRequest>[0]) =>
    executeSearchRequest(request, {
      getProviders: () => providers,
      resolveLocationBySearchSlug,
    }),
  getIncrementalSearchSnapshot: (
    request: Parameters<typeof getIncrementalSearchSnapshot>[0],
    cursor: number,
  ) =>
    getIncrementalSearchSnapshot(request, cursor, {
      getProviders: () => providers,
      resolveLocationBySearchSlug,
    }),
})

test('returns normalized flight one-way search results', async () => {
  const provider: ProviderAdapter = {
    provider: 'flight-test-provider',
    vertical: 'flight',
    async search(params) {
      assert.equal(params.vertical, 'flight')
      assert.equal(params.origin, 'ORL')
      assert.equal(params.destination, 'LAX')
      assert.equal(params.departDate, '2026-05-10')
      assert.equal(params.returnDate, undefined)
      return [buildFlightEntity()]
    },
    async resolveInventory() {
      return null
    },
    async fetchPrice() {
      return null
    },
  }

  let now = 1000
  const response = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&destination=LAX&departDate=2026-05-10',
    {
      ...withSearchService(provider, async (searchSlug) => {
        const token = searchSlug.toUpperCase()
        if (token === 'ORL') return buildAirportLocation('ORL', 'orlando-fl-us', 'Orlando')
        if (token === 'LAX') return buildAirportLocation('LAX', 'los-angeles-ca-us', 'Los Angeles')
        return null
      }),
      now: () => {
        now += 9
        return now
      },
    },
  )

  assert.equal(response.status, 200)
  assert.equal(response.body.ok, true)
  if (!response.body.ok) {
    assert.fail('expected a successful flight api response')
  }

  assert.deepEqual(response.body.data.request, {
    type: 'flight',
    origin: 'ORL',
    destination: 'LAX',
    departDate: '2026-05-10',
  })
  assert.equal(response.body.data.results.length, 1)
  assert.equal(response.body.data.results[0]?.vertical, 'flight')
  assert.deepEqual(response.body.data.metadata, {
    vertical: 'flight',
    totalResults: 1,
    providersQueried: ['flight-test-provider'],
    cacheHit: false,
    searchTimeMs: 9,
  })
})

test('returns normalized flight round-trip search results', async () => {
  const provider: ProviderAdapter = {
    provider: 'flight-test-provider',
    vertical: 'flight',
    async search(params) {
      assert.equal(params.vertical, 'flight')
      assert.equal(params.returnDate, '2026-05-15')
      return [buildFlightEntity()]
    },
    async resolveInventory() {
      return null
    },
    async fetchPrice() {
      return null
    },
  }

  const response = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&destination=LAX&departDate=2026-05-10&returnDate=2026-05-15',
    withSearchService(provider, async (searchSlug) => {
      const token = searchSlug.toUpperCase()
      if (token === 'ORL') return buildAirportLocation('ORL', 'orlando-fl-us', 'Orlando')
      if (token === 'LAX') return buildAirportLocation('LAX', 'los-angeles-ca-us', 'Los Angeles')
      return null
    }),
  )

  assert.equal(response.status, 200)
  assert.equal(response.body.ok, true)
  if (!response.body.ok) {
    assert.fail('expected a successful round-trip flight api response')
  }

  assert.deepEqual(response.body.data.request, {
    type: 'flight',
    origin: 'ORL',
    destination: 'LAX',
    departDate: '2026-05-10',
    returnDate: '2026-05-15',
  })
  assert.equal(response.body.data.metadata.vertical, 'flight')
  assert.equal(response.body.data.metadata.cacheHit, false)
  assert.equal(response.body.data.metadata.totalResults, 1)
})

test('marks cache misses in the search metadata', async () => {
  let searchCalls = 0
  const provider: ProviderAdapter = {
    provider: 'flight-test-provider',
    vertical: 'flight',
    async search() {
      searchCalls += 1
      return [buildFlightEntity()]
    },
    async resolveInventory() {
      return null
    },
    async fetchPrice() {
      return null
    },
  }

  const response = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&destination=LAX&departDate=2026-05-10',
    withSearchService(provider, async (searchSlug) => {
      const token = searchSlug.toUpperCase()
      if (token === 'ORL') return buildAirportLocation('ORL', 'orlando-fl-us', 'Orlando')
      if (token === 'LAX') return buildAirportLocation('LAX', 'los-angeles-ca-us', 'Los Angeles')
      return null
    }),
  )

  assert.equal(response.status, 200)
  assert.equal(response.body.ok, true)
  if (!response.body.ok) {
    assert.fail('expected a cache-miss response to succeed')
  }

  assert.equal(searchCalls, 1)
  assert.equal(response.body.data.metadata.cacheHit, false)
  assert.deepEqual(response.body.data.metadata.providersQueried, ['flight-test-provider'])
})

test('marks cache hits in the search metadata', async () => {
  let searchCalls = 0
  const provider: ProviderAdapter = {
    provider: 'flight-test-provider',
    vertical: 'flight',
    async search() {
      searchCalls += 1
      return [buildFlightEntity()]
    },
    async resolveInventory() {
      return null
    },
    async fetchPrice() {
      return null
    },
  }

  const overrides = withSearchService(provider, async (searchSlug) => {
    const token = searchSlug.toUpperCase()
    if (token === 'ORL') return buildAirportLocation('ORL', 'orlando-fl-us', 'Orlando')
    if (token === 'LAX') return buildAirportLocation('LAX', 'los-angeles-ca-us', 'Los Angeles')
    return null
  })

  const first = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&destination=LAX&departDate=2026-05-10',
    overrides,
  )
  const second = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&destination=LAX&departDate=2026-05-10',
    overrides,
  )

  assert.equal(first.status, 200)
  assert.equal(second.status, 200)
  assert.equal(first.body.ok, true)
  assert.equal(second.body.ok, true)
  if (!first.body.ok || !second.body.ok) {
    assert.fail('expected cache-hit test responses to succeed')
  }

  assert.equal(searchCalls, 1)
  assert.equal(first.body.data.metadata.cacheHit, false)
  assert.equal(second.body.data.metadata.cacheHit, true)
  assert.deepEqual(second.body.data.metadata.providersQueried, [])
  assert.deepEqual(second.body.data.request, first.body.data.request)
})

test('returns incremental batches and cursor metadata for progressive polling', async () => {
  const fastProvider: ProviderAdapter = {
    provider: 'flight-fast',
    vertical: 'flight',
    async search() {
      await new Promise((resolve) => setTimeout(resolve, 5))
      return [buildFlightEntity()]
    },
    async resolveInventory() {
      return null
    },
    async fetchPrice() {
      return null
    },
  }

  const slowProvider: ProviderAdapter = {
    provider: 'flight-slow',
    vertical: 'flight',
    async search() {
      await new Promise((resolve) => setTimeout(resolve, 20))
      return [
        toFlightSearchEntity(
          {
            itineraryId: 999,
            airline: 'United',
            airlineCode: 'UA',
            flightNumber: '999',
            serviceDate: '2026-05-10',
            origin: 'Orlando (ORL)',
            destination: 'Los Angeles (LAX)',
            originCode: 'ORL',
            destinationCode: 'LAX',
            stops: 0,
            duration: '5h 30m',
            cabinClass: 'economy',
            fareCode: 'Y',
            price: 355,
            currency: 'usd',
          },
          {
            departDate: '2026-05-10',
            priceAmountCents: 35500,
            snapshotTimestamp: '2026-03-14T12:00:00.000Z',
          },
        ),
      ]
    },
    async resolveInventory() {
      return null
    },
    async fetchPrice() {
      return null
    },
  }

  const overrides = withSearchProviders(
    [slowProvider, fastProvider],
    async (searchSlug) => {
      const token = searchSlug.toUpperCase()
      if (token === 'ORL') return buildAirportLocation('ORL', 'orlando-fl-us', 'Orlando')
      if (token === 'LAX') return buildAirportLocation('LAX', 'los-angeles-ca-us', 'Los Angeles')
      return null
    },
  )

  const first = await loadIncrementalSearchResultsApiResponse(
    '/api/search?incremental=1&type=flight&origin=ORL&destination=LAX&departDate=2026-05-10',
    overrides,
  )

  assert.equal(first.status, 200)
  assert.equal(first.body.ok, true)
  if (!first.body.ok) {
    assert.fail('expected an incremental search bootstrap response')
  }

  assert.equal(first.body.data.metadata.status, 'loading')
  assert.equal(first.body.data.batches.length, 0)

  await new Promise((resolve) => setTimeout(resolve, 10))

  const partial = await loadIncrementalSearchResultsApiResponse(
    '/api/search?incremental=1&type=flight&origin=ORL&destination=LAX&departDate=2026-05-10&cursor=0',
    overrides,
  )

  assert.equal(partial.status, 200)
  assert.equal(partial.body.ok, true)
  if (!partial.body.ok) {
    assert.fail('expected a partial incremental search response')
  }

  assert.equal(partial.body.data.metadata.status, 'partial')
  assert.equal(partial.body.data.metadata.cursor, 1)
  assert.equal(partial.body.data.batches[0]?.provider, 'flight-fast')

  await new Promise((resolve) => setTimeout(resolve, 20))

  const complete = await loadIncrementalSearchResultsApiResponse(
    `/api/search?incremental=1&type=flight&origin=ORL&destination=LAX&departDate=2026-05-10&cursor=${partial.body.data.metadata.cursor}`,
    overrides,
  )

  assert.equal(complete.status, 200)
  assert.equal(complete.body.ok, true)
  if (!complete.body.ok) {
    assert.fail('expected a completed incremental search response')
  }

  assert.equal(complete.body.data.metadata.status, 'complete')
  assert.equal(complete.body.data.batches.length, 1)
  assert.equal(complete.body.data.batches[0]?.provider, 'flight-slow')
  assert.equal(complete.body.data.metadata.totalResults, 2)
})

test('returns structured errors for invalid search types', async () => {
  const response = await loadSearchResultsApiResponse('/api/search?type=cruise&origin=LAX')

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, {
    ok: false,
    error: {
      code: 'INVALID_SEARCH_TYPE',
      field: 'type',
      message: 'type must be flight.',
    },
  })
})

test('returns invalid search type errors for hotel and car searches', async () => {
  const executeSearchRequestNever = async () => {
    assert.fail('search should not execute for a search type that is no longer served')
  }

  for (const url of [
    '/api/search?type=hotel&city=las-vegas-nv-us&checkIn=2026-05-10&checkOut=2026-05-15',
    '/api/search?type=car&airport=LAX&pickupDate=2026-05-10&dropoffDate=2026-05-15',
  ]) {
    const response = await loadSearchResultsApiResponse(url, {
      executeSearchRequest: executeSearchRequestNever,
    })

    assert.equal(response.status, 400)
    assert.deepEqual(response.body, {
      ok: false,
      error: {
        code: 'INVALID_SEARCH_TYPE',
        field: 'type',
        message: 'type must be flight.',
      },
    })
  }

  for (const route of [
    '/hotels/search/las-vegas-nv-us/2026-05-10/2026-05-15',
    '/car-rentals/search/LAX/2026-05-10/2026-05-15',
  ]) {
    const response = await loadIncrementalSearchResultsApiResponse(
      `/api/search?incremental=1&route=${encodeURIComponent(route)}`,
      {
        getIncrementalSearchSnapshot: executeSearchRequestNever,
      },
    )

    assert.equal(response.status, 400)
    assert.equal(response.body.ok, false)
    if (response.body.ok) {
      assert.fail('expected an invalid search type error')
    }

    assert.equal(response.body.error.code, 'INVALID_SEARCH_TYPE')
    assert.equal(response.body.error.field, 'route')
  }
})

test('returns structured errors for missing required fields', async () => {
  const response = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&departDate=2026-05-10',
  )

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, {
    ok: false,
    error: {
      code: 'MISSING_REQUIRED_FIELD',
      field: 'destination',
      message: 'destination is required.',
    },
  })
})

test('returns structured errors for invalid location codes', async () => {
  const response = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ZZZ&destination=LAX&departDate=2026-05-10',
    {
      executeSearchRequest: async () => {
        throw new SearchExecutionError(
          'LOCATION_NOT_FOUND',
          'origin "ZZZ" could not be mapped to a supported airport code.',
          { status: 404 },
        )
      },
    },
  )

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, {
    ok: false,
    error: {
      code: 'INVALID_LOCATION_CODE',
      field: 'origin',
      message: 'origin must reference a supported airport code.',
    },
  })
})

test('returns structured errors for invalid date ranges', async () => {
  const response = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&destination=LAX&departDate=2026-05-15&returnDate=2026-05-10',
  )

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, {
    ok: false,
    error: {
      code: 'INVALID_DATE_RANGE',
      field: 'returnDate',
      message: 'returnDate must be on or after departDate.',
    },
  })
})

test('returns stable execution failures when provider search fails', async () => {
  const provider: ProviderAdapter = {
    provider: 'flight-test-provider',
    vertical: 'flight',
    async search() {
      throw new Error('provider timeout')
    },
    async resolveInventory() {
      return null
    },
    async fetchPrice() {
      return null
    },
  }

  const response = await loadSearchResultsApiResponse(
    '/api/search?type=flight&origin=ORL&destination=LAX&departDate=2026-05-10',
    withSearchService(provider, async (searchSlug) => {
      const token = searchSlug.toUpperCase()
      if (token === 'ORL') return buildAirportLocation('ORL', 'orlando-fl-us', 'Orlando')
      if (token === 'LAX') return buildAirportLocation('LAX', 'los-angeles-ca-us', 'Los Angeles')
      return null
    }),
  )

  assert.equal(response.status, 500)
  assert.deepEqual(response.body, {
    ok: false,
    error: {
      code: 'SEARCH_EXECUTION_FAILED',
      message: 'Search execution failed. Please try again.',
    },
  })
})
