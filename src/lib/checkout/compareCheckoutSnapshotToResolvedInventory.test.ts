import assert from "node:assert/strict";
import test from "node:test";

import type { CheckoutItemSnapshot } from "../../types/checkout.ts";
import type { ResolvedInventoryRecord } from "../../types/inventory.ts";
import type { FlightBookableEntity } from "../../types/bookable-entity.ts";

const inventoryIdModule: typeof import("../inventory/inventory-id.ts") =
  await import(new URL("../inventory/inventory-id.ts", import.meta.url).href);
const compareModule: typeof import("./compareCheckoutSnapshotToResolvedInventory.ts") =
  await import(
    new URL("./compareCheckoutSnapshotToResolvedInventory.ts", import.meta.url)
      .href
  );

const { buildFlightInventoryId } = inventoryIdModule;
const { compareCheckoutSnapshotToResolvedInventory } = compareModule;

const buildInventoryId = (flightNumber = "123") =>
  buildFlightInventoryId({
    airlineCode: "DL",
    flightNumber,
    departDate: "2026-04-10",
    originCode: "JFK",
    destinationCode: "LAX",
  });

const buildFlightEntity = (
  overrides: Partial<FlightBookableEntity> = {},
): FlightBookableEntity => ({
  inventoryId: buildInventoryId(),
  vertical: "flight",
  provider: "flight-default",
  title: "Delta 123",
  subtitle: "JFK to LAX",
  imageUrl: null,
  href: "/flights/itinerary/test",
  snapshotTimestamp: "2026-03-16T09:00:00.000Z",
  price: {
    amountCents: 39900,
    currency: "USD",
  },
  bookingContext: {
    carrier: "DL",
    flightNumber: "123",
    origin: "JFK",
    destination: "LAX",
    departDate: "2026-04-10",
  },
  payload: {
    source: "search",
    priceSource: "live",
    providerInventoryId: 555,
    cabinClass: "economy",
    fareCode: "standard",
    departureAt: "2026-04-10T14:00:00.000Z",
    arrivalAt: "2026-04-10T20:05:00.000Z",
    itineraryType: "one-way",
    providerMetadata: {
      providerName: "flight-default",
      itineraryType: "one-way",
      requestedServiceDate: "2026-04-10",
      serviceDate: "2026-04-10",
    },
  },
  ...overrides,
});

const buildSnapshot = (
  overrides: Partial<CheckoutItemSnapshot> = {},
): CheckoutItemSnapshot => ({
  tripItemId: 8,
  itemType: "flight",
  vertical: "flight",
  entityId: 555,
  bookableEntityId: 555,
  inventory: {
    inventoryId: buildInventoryId(),
    providerInventoryId: 555,
    availability: null,
    bookableEntity: buildFlightEntity(),
    providerMetadata: {
      provider: "flight-default",
    },
  },
  title: "Delta 123",
  subtitle: "JFK to LAX",
  imageUrl: null,
  meta: [],
  startDate: "2026-04-10",
  endDate: "2026-04-10",
  snapshotTimestamp: "2026-03-16T09:00:00.000Z",
  pricing: {
    currencyCode: "USD",
    baseAmountCents: 39900,
    taxesAmountCents: null,
    feesAmountCents: null,
    totalAmountCents: 39900,
  },
  ...overrides,
});

const buildResolvedRecord = (
  overrides: Partial<ResolvedInventoryRecord> = {},
): ResolvedInventoryRecord => ({
  entity: buildFlightEntity(),
  checkedAt: "2026-03-16T09:05:00.000Z",
  isAvailable: true,
  ...overrides,
});

test("returns passed when the resolved inventory still matches the snapshot", () => {
  const result = compareCheckoutSnapshotToResolvedInventory({
    snapshot: buildSnapshot(),
    resolved: buildResolvedRecord(),
  });

  assert.equal(result.status, "passed");
  assert.equal(result.currentPricing?.totalAmountCents, 39900);
});

test("returns price_changed when price drift is detected", () => {
  const result = compareCheckoutSnapshotToResolvedInventory({
    snapshot: buildSnapshot(),
    resolved: buildResolvedRecord({
      entity: buildFlightEntity({
        price: {
          amountCents: 45900,
          currency: "USD",
        },
      }),
    }),
  });

  assert.equal(result.status, "price_changed");
  assert.equal(result.currentPricing?.totalAmountCents, 45900);
});

test("returns unavailable when the resolved inventory can no longer be sold", () => {
  const result = compareCheckoutSnapshotToResolvedInventory({
    snapshot: buildSnapshot(),
    resolved: buildResolvedRecord({
      isAvailable: false,
    }),
  });

  assert.equal(result.status, "unavailable");
});

test("returns changed when materially different inventory resolves", () => {
  const differentFlight = compareCheckoutSnapshotToResolvedInventory({
    snapshot: buildSnapshot(),
    resolved: buildResolvedRecord({
      entity: buildFlightEntity({
        inventoryId: buildInventoryId("456"),
        bookingContext: {
          ...buildFlightEntity().bookingContext,
          flightNumber: "456",
        },
      }),
    }),
  });

  assert.equal(differentFlight.status, "changed");
  assert.match(differentFlight.message || "", /no longer matches/i);

  const differentFare = compareCheckoutSnapshotToResolvedInventory({
    snapshot: buildSnapshot(),
    resolved: buildResolvedRecord({
      entity: buildFlightEntity({
        payload: {
          ...buildFlightEntity().payload,
          fareCode: "flex",
        },
      }),
    }),
  });

  assert.equal(differentFare.status, "changed");
  assert.match(differentFare.message || "", /no longer matches/i);
});
