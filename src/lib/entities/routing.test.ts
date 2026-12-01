import assert from "node:assert/strict";
import test from "node:test";

const inventoryIdModule: typeof import("../inventory/inventory-id.ts") = await import(
  new URL("../inventory/inventory-id.ts", import.meta.url).href
);
const routingModule: typeof import("./routing.ts") = await import(
  new URL("./routing.ts", import.meta.url).href
);

const { buildFlightInventoryId } = inventoryIdModule;
const {
  BookableEntityRouteError,
  buildBookableEntityPath,
  buildFlightEntityHref,
  isBookableEntityPath,
  parseBookableEntityRoute,
  parseBookableEntityRouteForVertical,
} = routingModule;

test("builds deterministic canonical flight entity routes", () => {
  const flightInventoryId = buildFlightInventoryId({
    airlineCode: "DL",
    flightNumber: "123",
    departDate: "2026-04-01",
    originCode: "JFK",
    destinationCode: "LAX",
  });

  assert.equal(
    buildFlightEntityHref(flightInventoryId),
    "/flights/itinerary/DL/123/2026-04-01/JFK/LAX",
  );
  assert.equal(
    buildFlightEntityHref({ inventoryId: flightInventoryId }),
    buildBookableEntityPath(flightInventoryId),
  );
});

test("parses canonical entity routes back into canonical inventory ids", () => {
  const flightPath = "/flights/itinerary/UA/987/2026-06-10/DEN/SFO";

  assert.equal(
    parseBookableEntityRoute(flightPath).inventoryId,
    "flight:UA:987:2026-06-10:DEN:SFO"
  );
  assert.equal(
    parseBookableEntityRouteForVertical("flight", flightPath).inventoryId,
    "flight:UA:987:2026-06-10:DEN:SFO"
  );
  assert.equal(
    parseBookableEntityRouteForVertical("flight", ["UA", "987", "2026-06-10", "DEN", "SFO"])
      .canonicalPath,
    flightPath,
  );
  assert.equal(isBookableEntityPath(flightPath), true);
  assert.equal(isBookableEntityPath("/flights/from-denver"), false);
});

test("rejects malformed or non-canonical entity routes", () => {
  assert.throws(
    () => parseBookableEntityRouteForVertical("flight", "/flights/itinerary/DL/123"),
    (error: unknown) => {
      assert.ok(error instanceof BookableEntityRouteError);
      assert.equal(error.code, "MALFORMED_ROUTE");
      return true;
    },
  );

  assert.throws(
    () => parseBookableEntityRoute("/flights/itinerary/DL/123/invalid-date/JFK/LAX"),
    (error: unknown) => {
      assert.ok(error instanceof BookableEntityRouteError);
      assert.equal(error.code, "INVALID_INVENTORY_ID");
      return true;
    },
  );
});

test("treats entity routes from retired verticals as unrecognised prefixes", () => {
  const retiredPaths = [
    "/hotels/stay/555/2026-04-01/2026-04-05/suite/2",
    "/cars/rental/lax-airport/2026-04-01T10-00/2026-04-05T10-00/suv",
  ];

  for (const path of retiredPaths) {
    assert.equal(isBookableEntityPath(path), false);
    assert.throws(
      () => parseBookableEntityRoute(path),
      (error: unknown) => {
        assert.ok(error instanceof BookableEntityRouteError);
        assert.equal(error.code, "INVALID_ROUTE_PREFIX");
        return true;
      },
    );
  }
});
