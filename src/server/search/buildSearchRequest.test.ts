import assert from "node:assert/strict";
import test from "node:test";

const buildSearchRequestModule: typeof import("./buildSearchRequest.ts") = await import(
  new URL("./buildSearchRequest.ts", import.meta.url).href
);

const { buildSearchRequest } = buildSearchRequestModule;

test("builds a normalized flight request from route-like input", () => {
  assert.deepEqual(
    buildSearchRequest({
      type: "flight",
      origin: " orl ",
      destination: "lax",
      departDate: "2026-05-10",
    }),
    {
      ok: true,
      data: {
        type: "flight",
        origin: "ORL",
        destination: "LAX",
        departDate: "2026-05-10",
      },
    },
  );
});

test("builds a normalized flight request from form-like input", () => {
  assert.deepEqual(
    buildSearchRequest({
      vertical: "flights",
      from: "orl",
      to: "LAX",
      departureDate: "2026-05-10",
      return: "2026-05-15",
    }),
    {
      ok: true,
      data: {
        type: "flight",
        origin: "ORL",
        destination: "LAX",
        departDate: "2026-05-10",
        returnDate: "2026-05-15",
      },
    },
  );
});

test("builds a normalized flight request from API-like input", () => {
  assert.deepEqual(
    buildSearchRequest(
      new URLSearchParams({
        type: "flight",
        origin: "orl",
        destination: "lax",
        departDate: "2026-05-10",
        returnDate: "2026-05-15",
      }),
    ),
    {
      ok: true,
      data: {
        type: "flight",
        origin: "ORL",
        destination: "LAX",
        departDate: "2026-05-10",
        returnDate: "2026-05-15",
      },
    },
  );
});

test("returns a missing required field error for empty required values", () => {
  assert.deepEqual(
    buildSearchRequest({
      type: "flight",
      origin: "orl",
      destination: " ",
      departDate: "2026-05-10",
    }),
    {
      ok: false,
      error: {
        code: "MISSING_REQUIRED_FIELD",
        field: "destination",
        message: "destination is required.",
        value: null,
      },
    },
  );
});

test("returns invalid date errors for malformed ISO dates", () => {
  assert.deepEqual(
    buildSearchRequest({
      type: "flight",
      origin: "orl",
      destination: "lax",
      departDate: "2026-02-30",
      returnDate: "2026-03-02",
    }),
    {
      ok: false,
      error: {
        code: "INVALID_DATE",
        field: "departDate",
        message: "departDate must be a valid ISO date in YYYY-MM-DD format.",
        value: "2026-02-30",
      },
    },
  );
});

test("returns invalid date range errors for inverted ranges", () => {
  assert.deepEqual(
    buildSearchRequest({
      type: "flight",
      origin: "orl",
      destination: "lax",
      departDate: "2026-05-10",
      returnDate: "2026-05-09",
    }),
    {
      ok: false,
      error: {
        code: "INVALID_DATE_RANGE",
        field: "returnDate",
        message: "returnDate must be on or after departDate.",
        value: "2026-05-09",
      },
    },
  );
});

test("returns invalid search type errors for unsupported search types", () => {
  assert.deepEqual(
    buildSearchRequest({
      type: "cruise",
      origin: "orl",
    }),
    {
      ok: false,
      error: {
        code: "INVALID_SEARCH_TYPE",
        field: "type",
        message: "type must be flight.",
        value: "cruise",
      },
    },
  );
});

test("returns invalid search type errors for search types that are no longer served", () => {
  for (const type of ["hotel", "hotels", "car", "car-rentals"]) {
    const result = buildSearchRequest(
      new URLSearchParams({
        type,
        city: "las-vegas-nv-us",
        airport: "lax",
        checkIn: "2026-05-10",
        checkOut: "2026-05-15",
        pickupDate: "2026-05-10",
        dropoffDate: "2026-05-15",
      }),
    );

    assert.equal(result.ok, false);
    assert.equal(result.ok ? null : result.error.code, "INVALID_SEARCH_TYPE");
    assert.equal(result.ok ? null : result.error.field, "type");
    assert.equal(result.ok ? null : result.error.value, type);
  }
});
