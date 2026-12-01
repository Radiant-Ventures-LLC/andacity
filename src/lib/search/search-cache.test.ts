import assert from 'node:assert/strict'
import test from 'node:test'

const searchCacheModule: typeof import('./search-cache.ts') = await import(
  new URL('./search-cache.ts', import.meta.url).href
)
const searchEntityModule: typeof import('./search-entity.ts') = await import(
  new URL('./search-entity.ts', import.meta.url).href
)

const {
  clearSearchCache,
  getCachedResults,
  getSearchCacheKey,
  getSearchCacheTtlMs,
  invalidateSearchCache,
  setCachedResults,
} = searchCacheModule

const { toFlightSearchEntity } = searchEntityModule

test.beforeEach(() => {
  clearSearchCache()
})

const buildFlightEntity = (
  overrides: {
    itineraryId?: number
    flightNumber?: string
    destination?: string
    destinationCode?: string
  } = {},
) =>
  toFlightSearchEntity(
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
      ...overrides,
    },
    {
      departDate: '2026-04-01',
      priceAmountCents: 39900,
      snapshotTimestamp: '2026-03-12T12:00:00.000Z',
    },
  )

test('builds deterministic flight cache keys from normalized inputs', () => {
  const first = getSearchCacheKey('flight', {
    origin: ' JFK ',
    destination: 'LAX',
    departDate: '2026-04-01',
    passengers: '1',
    cabinClass: ' Economy ',
    sort: 'Recommended',
    page: 1,
    pageSize: 6,
    departureWindows: ['Evening', 'Morning'],
    priceBand: '200-400',
    drawerOpen: true,
  })

  const second = getSearchCacheKey('flight', {
    originCode: 'jfk',
    destinationCode: ' lax ',
    departDate: '2026-04-01',
    passengers: 1,
    cabinClass: 'economy',
    sort: 'recommended',
    page: '1',
    pageSize: '6',
    filters: {
      departureWindows: ['morning', 'evening'],
      priceBand: '200-400',
    },
    expandedCardId: 'flight-1',
  })

  assert.equal(
    first,
    'flights:jfk:lax:2026-04-01:return=any:pax=1:trip=any:cabin=economy:sort=recommended:page=1:size=6:stops=any:depart=evening,morning:arrive=any:price=200-400',
  )
  assert.equal(first, second)
})

test('includes the flight return date in round-trip cache keys', () => {
  const key = getSearchCacheKey('flight', {
    origin: 'JFK',
    destination: 'LAX',
    departDate: '2026-04-01',
    returnDate: '2026-04-05',
    itineraryType: 'round-trip',
  })

  assert.equal(
    key,
    'flights:jfk:lax:2026-04-01:return=2026-04-05:pax=1:trip=round-trip:cabin=any:sort=recommended:page=1:size=6:stops=any:depart=any:arrive=any:price=any',
  )
})

test('ignores irrelevant flight UI state and normalizes list filters', () => {
  const first = getSearchCacheKey('flight', {
    from: ' JFK ',
    to: 'LAX',
    departDate: '2026-04-01',
    travelers: '2',
    departureWindows: ['Morning', 'evening', ' evening '],
    arrivalWindows: 'Night, Afternoon',
    filtersOpen: true,
  })

  const second = getSearchCacheKey('flight', {
    origin: 'jfk',
    destination: 'lax',
    serviceDate: '2026-04-01',
    passengers: 2,
    filters: {
      departureWindows: ['evening', 'morning'],
      arrivalWindows: ['afternoon', 'night'],
    },
    compareDrawer: 'open',
  })

  assert.equal(
    first,
    'flights:jfk:lax:2026-04-01:return=any:pax=2:trip=any:cabin=any:sort=recommended:page=1:size=6:stops=any:depart=evening,morning:arrive=afternoon,night:price=any',
  )
  assert.equal(first, second)
})

test('stores and returns canonical search entities', () => {
  const entity = buildFlightEntity()
  const params = {
    origin: 'jfk',
    destination: 'lax',
    departDate: '2026-04-01',
    passengers: 2,
  }
  const key = getSearchCacheKey('flight', params)

  setCachedResults('flight', key, params, [entity])

  const cached = getCachedResults<Array<typeof entity>>(key)
  assert.deepEqual(cached, [entity])
})

test('treats expired entries as cache misses', () => {
  const entity = buildFlightEntity()
  const params = {
    origin: 'jfk',
    destination: 'lax',
    departDate: '2026-04-01',
  }
  const key = getSearchCacheKey('flight', params)

  setCachedResults('flight', key, params, [entity], {
    ttlMs: 0,
  })

  assert.equal(getCachedResults(key), null)
})

test('invalidates one key and clears the entire cache', () => {
  const laxEntity = buildFlightEntity()
  const sfoEntity = buildFlightEntity({
    itineraryId: 654,
    flightNumber: '456',
    destination: 'San Francisco (SFO)',
    destinationCode: 'SFO',
  })
  const laxParams = {
    origin: 'jfk',
    destination: 'lax',
    departDate: '2026-04-01',
  }
  const sfoParams = {
    origin: 'jfk',
    destination: 'sfo',
    departDate: '2026-04-01',
  }

  const laxKey = getSearchCacheKey('flight', laxParams)
  const sfoKey = getSearchCacheKey('flight', sfoParams)
  assert.notEqual(laxKey, sfoKey)

  setCachedResults('flight', laxKey, laxParams, [laxEntity])
  setCachedResults('flight', sfoKey, sfoParams, [sfoEntity])

  invalidateSearchCache(laxKey)
  assert.equal(getCachedResults(laxKey), null)
  assert.deepEqual(getCachedResults(sfoKey), [sfoEntity])

  clearSearchCache()
  assert.equal(getCachedResults(sfoKey), null)
})

test('uses the configured TTL for flight searches', () => {
  assert.equal(getSearchCacheTtlMs('flight'), 5 * 60 * 1000)
})

test('returns the full normalized payload when callers store one alongside canonical entities', () => {
  const entity = buildFlightEntity()
  const params = {
    origin: 'jfk',
    destination: 'lax',
    departDate: '2026-04-01',
    departureWindows: ['morning'],
  }
  const key = getSearchCacheKey('flight', params)

  const pagePayload = {
    totalCount: 1,
    page: 1,
    pageSize: 1,
    totalPages: 1,
    activeSort: 'recommended',
    selectedFilters: {
      maxStops: null,
      departureWindows: ['morning'],
      arrivalWindows: [],
      cabinClass: '',
      priceBand: '',
    },
    facets: {
      maxStops: [],
      departureWindows: [],
      arrivalWindows: [],
      cabinClasses: [],
    },
    results: [
      {
        id: 'flight-1',
        searchEntity: entity,
      },
    ],
  }

  setCachedResults('flight', key, params, pagePayload.results, {
    value: pagePayload,
  })

  const cached = getCachedResults<typeof pagePayload>(key)
  assert.deepEqual(cached, pagePayload)
})
