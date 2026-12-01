import assert from "node:assert/strict";
import test from "node:test";

import type { BookableEntity } from "~/types/bookable-entity";
import type {
  BookableEntityPageLoadResult,
  ParsedBookableEntityRoute,
} from "~/types/bookable-entity-route";
import type { TripDetails } from "~/types/trips/trip";

const routingModule: typeof import("~/lib/entities/routing.ts") = await import(
  new URL("../../lib/entities/routing.ts", import.meta.url).href
);
const searchEntityModule: typeof import("~/lib/search/search-entity.ts") =
  await import(new URL("../../lib/search/search-entity.ts", import.meta.url).href);
const helperModule: typeof import("./addBookableEntityPageToTrip.ts") =
  await import(new URL("./addBookableEntityPageToTrip.ts", import.meta.url).href);

const { buildFlightEntityHref, parseBookableEntityRouteForVertical } = routingModule;
const { toBookableEntity, toFlightSearchEntity } = searchEntityModule;
const {
  AddBookableEntityToTripError,
  addBookableEntityPageToTrip,
} = helperModule;

const NOW = "2026-03-16T18:30:00.000Z";

const buildFlightEntity = (): BookableEntity =>
  toBookableEntity(
    toFlightSearchEntity(
      {
        itineraryId: 321,
        airline: "Delta",
        airlineCode: "DL",
        flightNumber: "123",
        serviceDate: "2026-04-01",
        origin: "New York (JFK)",
        destination: "Los Angeles (LAX)",
        originCode: "JFK",
        destinationCode: "LAX",
        stops: 0,
        duration: "6h 5m",
        cabinClass: "economy",
        fareCode: "Y",
        price: 399,
        currency: "USD",
      },
      {
        departDate: "2026-04-01",
        priceAmountCents: 39900,
        snapshotTimestamp: NOW,
      },
    ),
  );

const buildResolvedPage = (
  entity: BookableEntity,
): Extract<BookableEntityPageLoadResult, { kind: "resolved" }> => ({
  kind: "resolved",
  vertical: "flight",
  status: 200,
  route: parseBookableEntityRouteForVertical(
    "flight",
    buildFlightEntityHref(entity),
  ) as ParsedBookableEntityRoute,
  entity,
  resolution: {
    checkedAt: NOW,
    isAvailable: true,
  },
});

const buildTrip = (overrides: Partial<TripDetails> = {}): TripDetails => ({
  id: 7,
  name: "Trip for Delta 123",
  status: "draft",
  itemCount: 0,
  startDate: null,
  endDate: null,
  estimatedTotalCents: 0,
  currencyCode: "USD",
  hasMixedCurrencies: false,
  updatedAt: NOW,
  bookingSessionId: null,
  notes: null,
  metadata: {},
  editing: {
    autoRebalance: false,
    lockedItemCount: 0,
  },
  citiesInvolved: [],
  pricing: {
    currencyCode: "USD",
    snapshotTotalCents: 0,
    currentTotalCents: 0,
    priceDeltaCents: 0,
    hasMixedCurrencies: false,
    hasPartialPricing: false,
    driftCounts: {
      increased: 0,
      decreased: 0,
      unchanged: 0,
      unavailable: 0,
    },
    verticals: [],
  },
  revalidation: {
    status: "all_valid",
    checkedAt: null,
    expiresAt: null,
    itemStatusCounts: {
      valid: 0,
      price_changed: 0,
      unavailable: 0,
      error: 0,
    },
    summary: "All trip items still match the latest live inventory checks.",
  },
  intelligence: {
    status: "valid_itinerary",
    checkedAt: null,
    expiresAt: null,
    itemStatusCounts: {
      valid: 0,
      unavailable: 0,
      stale: 0,
      price_only_changed: 0,
    },
    issueCounts: {
      warning: 0,
      blocking: 0,
    },
    issues: [],
  },
  items: [],
  ...overrides,
});

test("creates a persisted trip when no explicit trip context is present", async () => {
  const entity = buildFlightEntity();
  const createdTrip = buildTrip({ id: 10, name: "Trip for Delta 123" });
  const updatedTrip = buildTrip({ id: 10, itemCount: 1 });
  let capturedCreateName: string | undefined;
  let capturedTripId: number | null = null;

  const result = await addBookableEntityPageToTrip(
    {
      vertical: "flight",
      route: buildFlightEntityHref(entity),
    },
    {
      dependencies: {
        loadPageFn: async () => buildResolvedPage(entity),
        createTripAssemblyFn: async (input) => {
          capturedCreateName = input?.name;
          return createdTrip;
        },
        addBookableEntityToTripFn: async (input) => {
          capturedTripId = input.tripId;
          return updatedTrip;
        },
      },
    },
  );

  assert.equal(result.trip.id, 10);
  assert.equal(result.tripResolution, "created_trip");
  assert.equal(result.duplicatePolicy, "ignore_existing");
  assert.equal(capturedCreateName, "Trip for Delta 123");
  assert.equal(capturedTripId, 10);
});

test("reuses the requested persisted trip when trip context is provided", async () => {
  const entity = buildFlightEntity();
  const requestedTrip = buildTrip({ id: 42, name: "Spring planning trip" });
  const updatedTrip = buildTrip({ id: 42, itemCount: 1 });
  let capturedTripId: number | null = null;

  const result = await addBookableEntityPageToTrip(
    {
      vertical: "flight",
      route: buildFlightEntityHref(entity),
      preferredTripId: 42,
    },
    {
      dependencies: {
        loadPageFn: async () => buildResolvedPage(entity),
        getTripDetailsFn: async (tripId) =>
          tripId === 42 ? requestedTrip : null,
        createTripAssemblyFn: async () => {
          throw new Error("should not create a new trip when trip context exists");
        },
        addBookableEntityToTripFn: async (input) => {
          capturedTripId = input.tripId;
          return updatedTrip;
        },
      },
    },
  );

  assert.equal(result.trip.id, 42);
  assert.equal(result.tripResolution, "requested_trip");
  assert.equal(capturedTripId, 42);
});

test("surfaces add-time unavailability before the trip mutation runs", async () => {
  const entity = buildFlightEntity();

  await assert.rejects(
    () =>
      addBookableEntityPageToTrip(
        {
          vertical: "flight",
          route: buildFlightEntityHref(entity),
        },
        {
          dependencies: {
            loadPageFn: async () => ({
              ...buildResolvedPage(entity),
              kind: "unavailable",
              status: 409,
              reason: "inventory_unavailable",
            }),
          },
        },
      ),
    (error: unknown) => {
      assert.ok(error instanceof AddBookableEntityToTripError);
      assert.equal(error.code, "entity_unavailable");
      return true;
    },
  );
});

test("fails clearly when explicit trip context points to a missing trip", async () => {
  const entity = buildFlightEntity();

  await assert.rejects(
    () =>
      addBookableEntityPageToTrip(
        {
          vertical: "flight",
          route: buildFlightEntityHref(entity),
          preferredTripId: 999,
        },
        {
          dependencies: {
            loadPageFn: async () => buildResolvedPage(entity),
            getTripDetailsFn: async () => null,
          },
        },
      ),
    (error: unknown) => {
      assert.ok(error instanceof AddBookableEntityToTripError);
      assert.equal(error.code, "trip_not_found");
      return true;
    },
  );
});
