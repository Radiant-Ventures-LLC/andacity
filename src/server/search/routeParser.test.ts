import assert from "node:assert/strict";
import test from "node:test";

const routeParserModule: typeof import('./routeParser.ts') = await import(
  new URL('./routeParser.ts', import.meta.url).href
)

const {
  SearchRouteError,
  parseSearchRequestInput,
  parseSearchRoute,
} = routeParserModule

test('parses one-way and round-trip flight search routes', () => {
  assert.deepEqual(parseSearchRoute('/flights/search/orl-lax/2026-05-10'), {
    type: 'flight',
    origin: 'ORL',
    destination: 'LAX',
    departDate: '2026-05-10',
  })

  assert.deepEqual(
    parseSearchRoute('/flights/search/ORL-LAX/2026-05-10/return/2026-05-15'),
    {
      type: 'flight',
      origin: 'ORL',
      destination: 'LAX',
      departDate: '2026-05-10',
      returnDate: '2026-05-15',
    },
  )
})

test('parses direct SearchRequest query input with route-compatible validation', () => {
  const input = new URLSearchParams({
    type: 'flight',
    origin: 'orl',
    destination: 'lax',
    departDate: '2026-06-01',
    returnDate: '2026-06-05',
  })

  assert.deepEqual(parseSearchRequestInput(input), {
    type: 'flight',
    origin: 'ORL',
    destination: 'LAX',
    departDate: '2026-06-01',
    returnDate: '2026-06-05',
  })
})

test('parses same-day round-trip routes under current product date rules', () => {
  assert.deepEqual(
    parseSearchRoute('/flights/search/ORL-LAX/2026-05-10/return/2026-05-10'),
    {
      type: 'flight',
      origin: 'ORL',
      destination: 'LAX',
      departDate: '2026-05-10',
      returnDate: '2026-05-10',
    },
  )
})

test('rejects search routes for verticals that are no longer served', () => {
  for (const route of [
    '/hotels/search/las-vegas-nv-us/2026-05-10/2026-05-15',
    '/car-rentals/search/lax/2026-05-10/2026-05-15',
    '/cars/search/LAX/2026-05-10/2026-05-15',
  ]) {
    assert.throws(
      () => parseSearchRoute(route),
      (error: unknown) => {
        assert.ok(error instanceof SearchRouteError)
        assert.equal(error.code, 'INVALID_SEARCH_TYPE')
        assert.equal(error.field, 'route')
        assert.equal(error.status, 400)
        return true
      },
    )
  }

  assert.throws(
    () =>
      parseSearchRequestInput(
        new URLSearchParams({
          type: 'hotel',
          city: 'miami-fl-us',
          checkIn: '2026-06-01',
          checkOut: '2026-06-05',
        }),
      ),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'INVALID_SEARCH_TYPE')
      assert.equal(error.field, 'type')
      return true
    },
  )
})

test('returns malformed route errors for unsupported route patterns', () => {
  assert.throws(
    () => parseSearchRoute('/flights/search/orllax/2026-05-10'),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'MALFORMED_ROUTE')
      return true
    },
  )
})

test('returns invalid date errors for impossible or inverted date ranges', () => {
  assert.throws(
    () => parseSearchRoute('/flights/search/ORL-LAX/2026-02-30'),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'INVALID_DATE')
      assert.equal(error.field, 'departDate')
      return true
    },
  )

  assert.throws(
    () => parseSearchRoute('/flights/search/ORL-LAX/2026-05-10/return/2026-02-30'),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'INVALID_DATE')
      assert.equal(error.field, 'returnDate')
      return true
    },
  )

  assert.throws(
    () => parseSearchRoute('/flights/search/ORL-LAX/2026-05-10/return/2026-05-09'),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'INVALID_DATE_RANGE')
      assert.equal(error.field, 'returnDate')
      return true
    },
  )
})

test('returns invalid location errors for malformed location tokens', () => {
  assert.throws(
    () => parseSearchRoute('/flights/search/ORLL-LAX/2026-05-10'),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'INVALID_LOCATION_CODE')
      assert.equal(error.field, 'origin')
      return true
    },
  )

  assert.throws(
    () => parseSearchRoute('/flights/search/ORL-L4X/2026-05-10'),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'INVALID_LOCATION_CODE')
      assert.equal(error.field, 'destination')
      return true
    },
  )

  assert.throws(
    () =>
      parseSearchRequestInput(
        new URLSearchParams({
          type: 'flight',
          origin: 'LAX',
          destination: 'LAX',
          departDate: '2026-05-10',
        }),
      ),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'INVALID_LOCATION_CODE')
      assert.equal(error.field, 'destination')
      return true
    },
  )
})

test('returns malformed route errors for invalid canonical flight route tokens', () => {
  assert.throws(
    () => parseSearchRoute('/flights/search/INVALID/2026-05-10'),
    (error: unknown) => {
      assert.ok(error instanceof SearchRouteError)
      assert.equal(error.code, 'MALFORMED_ROUTE')
      assert.equal(error.field, 'route')
      return true
    },
  )
})
