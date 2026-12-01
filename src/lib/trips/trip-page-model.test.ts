import assert from "node:assert/strict";
import test from "node:test";

import type { AvailabilityConfidenceModel } from "../inventory/availability-confidence.ts";
import type { InventoryFreshnessModel } from "../inventory/freshness.ts";
import type { TripDetails, TripItem } from "../../types/trips/trip.ts";

const inventoryIdModule: typeof import("../inventory/inventory-id.ts") = await import(
  new URL("../inventory/inventory-id.ts", import.meta.url).href
);
const tripPageModelModule: typeof import("./trip-page-model.ts") = await import(
  new URL("./trip-page-model.ts", import.meta.url).href
);

const { buildFlightInventoryId } = inventoryIdModule;
const { mapTripDetailsToTripPageModel } = tripPageModelModule;

const freshness: InventoryFreshnessModel = {
  checkedAt: "2026-03-16T09:00:00.000Z",
  ageMs: 0,
  state: "just_checked",
  label: "Just checked",
  checkedLabel: "Checked just now",
  relativeLabel: "just now",
  detailLabel: "Checked moments ago.",
  stale: false,
  profile: "availability_revalidation",
};

const confidence: AvailabilityConfidenceModel = {
  state: "available_fresh",
  match: "exact",
  label: "Available",
  supportText: null,
  detailLabel: "Availability confirmed.",
  checkedAt: "2026-03-16T09:00:00.000Z",
  relativeLabel: "just now",
  stale: false,
  degraded: false,
};

const buildTripItem = (overrides: Partial<TripItem>): TripItem => {
  return {
    id: 1,
    tripId: 42,
    itemType: "flight",
    inventoryId: "flight:test",
    bookingSessionId: null,
    position: 0,
    locked: false,
    title: "Base item",
    subtitle: null,
    startDate: null,
    endDate: null,
    snapshotPriceCents: 10000,
    snapshotCurrencyCode: "USD",
    snapshotTimestamp: "2026-03-15T18:00:00.000Z",
    currentPriceCents: 10000,
    currentCurrencyCode: "USD",
    priceDriftStatus: "unchanged",
    priceDriftCents: 0,
    availabilityConfidence: confidence,
    freshness,
    availabilityStatus: "valid",
    availabilityCheckedAt: "2026-03-16T09:00:00.000Z",
    availabilityExpiresAt: "2026-03-16T15:00:00.000Z",
    revalidation: {
      itemId: 1,
      inventoryId: "flight:test",
      checkedAt: "2026-03-16T09:00:00.000Z",
      status: "valid",
      message: "Base item still matches the saved inventory snapshot.",
      currentPriceCents: 10000,
      currentCurrencyCode: "USD",
      snapshotPriceCents: 10000,
      snapshotCurrencyCode: "USD",
      priceDeltaCents: 0,
      isAvailable: true,
      issues: [],
    },
    bookableEntity: null,
    imageUrl: null,
    meta: [],
    issues: [],
    startCityName: null,
    endCityName: null,
    flightItineraryId: null,
    liveFlightServiceDate: null,
    liveFlightDepartureAt: null,
    liveFlightArrivalAt: null,
    liveFlightItineraryType: null,
    inventorySnapshot: null,
    metadata: {},
    createdAt: "2026-03-15T18:00:00.000Z",
    updatedAt: "2026-03-16T08:00:00.000Z",
    ...overrides,
  };
};

const buildTripDetails = (items: TripItem[]): TripDetails => {
  return {
    id: 42,
    name: "Southwest spring break",
    status: "planning",
    itemCount: items.length,
    startDate: "2026-04-10",
    endDate: "2026-04-14",
    estimatedTotalCents: items.reduce((sum, item) => sum + item.snapshotPriceCents, 0),
    currencyCode: "USD",
    hasMixedCurrencies: false,
    updatedAt: "2026-03-16T12:00:00.000Z",
    bookingSessionId: "booking_session_1234567890",
    notes: null,
    metadata: {},
    editing: {
      autoRebalance: true,
      lockedItemCount: 0,
    },
    citiesInvolved: ["Phoenix", "Los Angeles"],
    pricing: {
      currencyCode: "USD",
      snapshotTotalCents: items.reduce((sum, item) => sum + item.snapshotPriceCents, 0),
      currentTotalCents: items.reduce(
        (sum, item) => sum + (item.currentPriceCents ?? item.snapshotPriceCents),
        0,
      ),
      priceDeltaCents: 0,
      hasMixedCurrencies: false,
      hasPartialPricing: false,
      driftCounts: {
        increased: 0,
        decreased: 0,
        unchanged: items.length,
        unavailable: 0,
      },
      verticals: [],
    },
    revalidation: {
      status: "all_valid",
      checkedAt: "2026-03-16T09:00:00.000Z",
      expiresAt: "2026-03-16T15:00:00.000Z",
      itemStatusCounts: {
        valid: items.length,
        price_changed: 0,
        unavailable: 0,
        error: 0,
      },
      summary: "All trip items still match the latest live inventory checks.",
    },
    intelligence: {
      status: "valid_itinerary",
      checkedAt: "2026-03-16T09:00:00.000Z",
      expiresAt: "2026-03-16T15:00:00.000Z",
      itemStatusCounts: {
        valid: items.length,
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
    items,
  };
};

test("maps persisted trip details into grouped trip page models", () => {
  const flightInventoryId = buildFlightInventoryId({
    airlineCode: "DL",
    flightNumber: "123",
    departDate: "2026-04-10",
    originCode: "JFK",
    destinationCode: "LAX",
  });
  const returnInventoryId = buildFlightInventoryId({
    airlineCode: "UA",
    flightNumber: "456",
    departDate: "2026-04-14",
    originCode: "LAX",
    destinationCode: "JFK",
  });

  const trip = buildTripDetails([
    buildTripItem({
      id: 10,
      itemType: "flight",
      inventoryId: flightInventoryId,
      title: "Delta Air Lines",
      subtitle: "New York -> Los Angeles",
      startDate: "2026-04-10",
      endDate: "2026-04-10",
      snapshotPriceCents: 54000,
      meta: ["Nonstop", "Economy"],
      startCityName: "New York",
      endCityName: "Los Angeles",
      flightItineraryId: 321,
      liveFlightServiceDate: "2026-04-10",
      liveFlightDepartureAt: "2026-04-10T13:15:00.000Z",
      liveFlightArrivalAt: "2026-04-10T16:30:00.000Z",
      liveFlightItineraryType: "one-way",
      bookableEntity: {
        inventoryId: flightInventoryId,
        vertical: "flight",
        provider: "delta",
        title: "Delta Air Lines",
        subtitle: "JFK -> LAX",
        imageUrl: null,
        href: "/flights/itinerary/DL/123/2026-04-10/JFK/LAX",
        snapshotTimestamp: "2026-03-15T18:00:00.000Z",
        price: {
          amountCents: 54000,
          currency: "USD",
        },
        bookingContext: {
          carrier: "Delta",
          flightNumber: "123",
          origin: "JFK",
          destination: "LAX",
          departDate: "2026-04-10",
        },
        payload: {
          source: "trip_item",
          priceSource: "snapshot",
          providerInventoryId: 321,
          cabinClass: "economy",
          fareCode: "standard",
          departureAt: "2026-04-10T13:15:00.000Z",
          arrivalAt: "2026-04-10T16:30:00.000Z",
          itineraryType: "one-way",
          policy: null,
          segments: null,
          providerMetadata: null,
        },
      },
    }),
    buildTripItem({
      id: 11,
      itemType: "flight",
      inventoryId: returnInventoryId,
      title: "United Airlines",
      subtitle: "Los Angeles -> New York",
      startDate: "2026-04-14",
      endDate: "2026-04-14",
      snapshotPriceCents: 36000,
      meta: ["1 stop", "Economy"],
      startCityName: "Los Angeles",
      endCityName: "New York",
      flightItineraryId: 654,
      liveFlightServiceDate: "2026-04-14",
      liveFlightItineraryType: "one-way",
    }),
  ]);

  const page = mapTripDetailsToTripPageModel(trip);

  assert.equal(page.summary.reference, "TRIP-000042");
  assert.equal(page.summary.totalItemCount, 2);
  assert.equal(page.summary.itemCounts.flight, 2);
  assert.equal(page.summary.savedTotalLabel, "$900");
  assert.equal(
    page.summary.savedTotalContext,
    "Persisted add-time prices from the trip snapshot.",
  );
  assert.equal(page.summary.continueHref, "/trips?trip=42");
  assert.equal(page.summary.checkoutHref, "/checkout?trip=42");
  assert.equal(page.summary.checkoutReadiness.isReady, true);
  assert.deepEqual(
    page.groups.map((group) => group.itemType),
    ["flight"],
  );

  const flightGroup = page.groups[0];

  assert.equal(flightGroup.itemType, "flight");
  assert.equal(flightGroup.title, "Flights");
  assert.equal(flightGroup.count, 2);
  assert.equal(flightGroup.items[0].routeSummary, "JFK -> LAX");
  assert.equal(flightGroup.items[0].airlineSummary, "Delta 123");
  assert.equal(flightGroup.items[0].viewHref, "/flights/itinerary/DL/123/2026-04-10/JFK/LAX");
  assert.equal(flightGroup.items[0].itineraryLabel, "One Way");

  assert.equal(flightGroup.items[1].routeSummary, "Los Angeles -> New York");
  assert.equal(flightGroup.items[1].airlineSummary, "United Airlines");
  assert.equal(flightGroup.items[1].departureLabel, "Apr 14, 2026");
});

test("maps empty persisted trips into an empty grouped page model", () => {
  const page = mapTripDetailsToTripPageModel(buildTripDetails([]));

  assert.equal(page.isEmpty, true);
  assert.equal(page.summary.savedTotalLabel, "No items yet");
  assert.equal(page.summary.itemCounts.flight, 0);
  assert.equal(page.summary.checkoutReadiness.isReady, false);
  assert.deepEqual(page.groups, []);
});
