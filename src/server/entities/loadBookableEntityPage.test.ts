import assert from "node:assert/strict";
import test from "node:test";

const inventoryIdModule: typeof import("~/lib/inventory/inventory-id.ts") = await import(
  new URL("../../lib/inventory/inventory-id.ts", import.meta.url).href
);
const routingModule: typeof import("~/lib/entities/routing.ts") = await import(
  new URL("../../lib/entities/routing.ts", import.meta.url).href
);
const searchEntityModule: typeof import("~/lib/search/search-entity.ts") = await import(
  new URL("../../lib/search/search-entity.ts", import.meta.url).href
);
const helperModule: typeof import("./loadBookableEntityPage.ts") = await import(
  new URL("./loadBookableEntityPage.ts", import.meta.url).href
);

const { buildFlightInventoryId } = inventoryIdModule;
const { buildFlightEntityHref } = routingModule;
const { toBookableEntity, toFlightSearchEntity } = searchEntityModule;
const { loadBookableEntityPage } = helperModule;

const buildFlightEntity = (input: { itineraryId?: number; flightNumber?: string } = {}) =>
  toBookableEntity(
    toFlightSearchEntity(
      {
        itineraryId: input.itineraryId ?? 321,
        airline: "Delta",
        airlineCode: "DL",
        flightNumber: input.flightNumber ?? "123",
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
        snapshotTimestamp: "2026-03-16T12:00:00.000Z",
      },
    ),
  );

test("returns a resolved loader contract when inventory resolves exactly", async () => {
  const entity = buildFlightEntity();
  const result = await loadBookableEntityPage(
    {
      vertical: "flight",
      route: buildFlightEntityHref(entity),
    },
    {
      resolveRecord: async () => ({
        entity,
        checkedAt: "2026-03-16T12:30:00.000Z",
        isAvailable: true,
      }),
    },
  );

  assert.equal(result.kind, "resolved");
  if (result.kind !== "resolved") {
    assert.fail("expected a resolved entity page result");
  }

  assert.equal(result.status, 200);
  assert.equal(result.route.inventoryId, entity.inventoryId);
  assert.equal(result.entity.inventoryId, entity.inventoryId);
});

test("returns invalid_route without hitting inventory resolution for malformed URLs", async () => {
  let resolveCalls = 0;

  const result = await loadBookableEntityPage(
    {
      vertical: "flight",
      route: "/flights/itinerary/DL/123",
    },
    {
      resolveRecord: async () => {
        resolveCalls += 1;
        return null;
      },
    },
  );

  assert.equal(result.kind, "invalid_route");
  assert.equal(result.status, 400);
  assert.equal(resolveCalls, 0);
});

test("returns not_found when the canonical route parses but live inventory does not resolve", async () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: "DL",
    flightNumber: "123",
    departDate: "2026-04-01",
    originCode: "JFK",
    destinationCode: "LAX",
  });
  const result = await loadBookableEntityPage(
    {
      vertical: "flight",
      route: buildFlightEntityHref(inventoryId),
    },
    {
      resolveRecord: async () => null,
    },
  );

  assert.equal(result.kind, "not_found");
  if (result.kind !== "not_found") {
    assert.fail("expected a not_found entity page result");
  }

  assert.equal(result.status, 404);
  assert.equal(result.requestedInventoryId, inventoryId);
});

test("returns resolution_error when live inventory resolution throws unexpectedly", async () => {
  const inventoryId = buildFlightInventoryId({
    airlineCode: "DL",
    flightNumber: "123",
    departDate: "2026-04-01",
    originCode: "JFK",
    destinationCode: "LAX",
  });

  const result = await loadBookableEntityPage(
    {
      vertical: "flight",
      route: buildFlightEntityHref(inventoryId),
    },
    {
      resolveRecord: async () => {
        throw new Error("resolver offline");
      },
    },
  );

  assert.equal(result.kind, "resolution_error");
  if (result.kind !== "resolution_error") {
    assert.fail("expected a resolution_error entity page result");
  }

  assert.equal(result.status, 503);
  assert.equal(result.requestedInventoryId, inventoryId);
  assert.equal(result.message, "resolver offline");
});

test("returns unavailable when the exact canonical entity resolves but inventory is not bookable", async () => {
  const entity = buildFlightEntity();
  const result = await loadBookableEntityPage(
    {
      vertical: "flight",
      route: buildFlightEntityHref(entity),
    },
    {
      resolveRecord: async () => ({
        entity,
        checkedAt: "2026-03-16T12:30:00.000Z",
        isAvailable: false,
      }),
    },
  );

  assert.equal(result.kind, "unavailable");
  if (result.kind !== "unavailable") {
    assert.fail("expected an unavailable entity page result");
  }

  assert.equal(result.status, 409);
  assert.equal(result.entity.inventoryId, entity.inventoryId);
});

test("returns revalidation_required when live inventory drifts to a different canonical entity", async () => {
  const requestedEntity = buildFlightEntity();
  const replacementEntity = buildFlightEntity({
    itineraryId: 654,
    flightNumber: "456",
  });

  const result = await loadBookableEntityPage(
    {
      vertical: "flight",
      route: buildFlightEntityHref(requestedEntity),
    },
    {
      resolveRecord: async () => ({
        entity: replacementEntity,
        checkedAt: "2026-03-16T12:30:00.000Z",
        isAvailable: true,
      }),
    },
  );

  assert.equal(result.kind, "revalidation_required");
  if (result.kind !== "revalidation_required") {
    assert.fail("expected a revalidation_required entity page result");
  }

  assert.equal(result.status, 409);
  assert.equal(result.requestedInventoryId, requestedEntity.inventoryId);
  assert.equal(result.resolvedInventoryId, replacementEntity.inventoryId);
  assert.notEqual(requestedEntity.inventoryId, replacementEntity.inventoryId);
});

test("returns invalid_route for entity routes from retired verticals", async () => {
  let resolveCalls = 0;

  const result = await loadBookableEntityPage(
    {
      vertical: "flight",
      route: "/hotels/stay/555/2026-04-01/2026-04-05/suite/2",
    },
    {
      resolveRecord: async () => {
        resolveCalls += 1;
        return null;
      },
    },
  );

  assert.equal(result.kind, "invalid_route");
  assert.equal(result.status, 400);
  assert.equal(resolveCalls, 0);
});
