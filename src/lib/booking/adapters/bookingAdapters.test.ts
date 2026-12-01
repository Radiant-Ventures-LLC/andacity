import assert from "node:assert/strict";
import test from "node:test";

import type { FlightBookableEntity } from "~/types/bookable-entity";
import type { CreateProviderBookingInput } from "~/types/booking-adapter";
import type { CheckoutItemSnapshot } from "~/types/checkout";
import type { ResolvedInventoryRecord } from "~/types/inventory";

const adaptersModule: typeof import("./createBooking.ts") = await import(
  new URL("./createBooking.ts", import.meta.url).href
);
const sanitizeModule: typeof import("../sanitizeBookingRequestSnapshot.ts") =
  await import(
    new URL("../sanitizeBookingRequestSnapshot.ts", import.meta.url).href
  );
const flightRequestModule: typeof import(
  "../../providers/flight/booking/mapBookingRequest.ts"
) = await import(
  new URL("../../providers/flight/booking/mapBookingRequest.ts", import.meta.url)
    .href
);
const flightResponseModule: typeof import(
  "../../providers/flight/booking/mapBookingResponse.ts"
) = await import(
  new URL(
    "../../providers/flight/booking/mapBookingResponse.ts",
    import.meta.url,
  ).href
);

const { createBooking } = adaptersModule;
const { sanitizeBookingRequestSnapshot } = sanitizeModule;
const { mapFlightBookingRequest } = flightRequestModule;
const { mapFlightBookingResponse } = flightResponseModule;

const buildFlightEntity = (): FlightBookableEntity => ({
  inventoryId: "flight:DL:123:2026-04-01:JFK:LAX",
  vertical: "flight",
  provider: "flight-default",
  title: "Delta 123",
  subtitle: "JFK to LAX",
  imageUrl: null,
  href: "/flights/itinerary/test",
  snapshotTimestamp: "2026-03-18T12:00:00.000Z",
  price: {
    amountCents: 39900,
    currency: "USD",
  },
  bookingContext: {
    carrier: "DL",
    flightNumber: "123",
    origin: "JFK",
    destination: "LAX",
    departDate: "2026-04-01",
  },
  payload: {
    source: "search",
    priceSource: "live",
    providerInventoryId: 321,
    cabinClass: "economy",
    fareCode: "standard",
    departureAt: "2026-04-01T14:00:00.000Z",
    arrivalAt: "2026-04-01T20:05:00.000Z",
    itineraryType: "one-way",
    policy: {
      refundable: false,
      changeable: true,
      checkedBagsIncluded: 1,
      seatsRemaining: 4,
    },
    segments: [],
    providerMetadata: {
      providerName: "flight-default",
      itineraryType: "one-way",
      requestedServiceDate: "2026-04-01",
      serviceDate: "2026-04-01",
    },
  },
});

const buildCheckoutItem = (
  vertical: CheckoutItemSnapshot["vertical"],
  entity: FlightBookableEntity,
): CheckoutItemSnapshot => {
  const requestedServiceDate =
    entity.payload.providerMetadata?.requestedServiceDate ?? null;
  const startDate = entity.bookingContext.departDate;
  const endDate = null;

  return {
    tripItemId: 1,
    itemType: vertical,
    vertical,
    entityId: 100,
    bookableEntityId: 200,
    inventory: {
      inventoryId: entity.inventoryId,
      providerInventoryId: entity.payload.providerInventoryId,
      availability: null,
      bookableEntity: entity,
      providerMetadata: {
        provider: entity.provider,
        requestedServiceDate,
      },
    },
    title: entity.title,
    subtitle: entity.subtitle,
    imageUrl: entity.imageUrl,
    meta: [],
    startDate,
    endDate,
    snapshotTimestamp: "2026-03-18T12:00:00.000Z",
    pricing: {
      currencyCode: "USD",
      baseAmountCents: 39900,
      taxesAmountCents: 0,
      feesAmountCents: 0,
      totalAmountCents: 39900,
    },
  };
};

const buildInput = (
  vertical: CreateProviderBookingInput["vertical"],
  provider: string,
  entity: FlightBookableEntity,
): CreateProviderBookingInput => {
  const checkoutItem = buildCheckoutItem(vertical, entity);
  return {
    checkoutSessionId: "cko_test",
    bookingRunId: "brn_test",
    checkoutItemKey: "trip-item:1:test",
    vertical,
    provider,
    canonicalEntityId: 100,
    canonicalBookableEntityId: 200,
    canonicalInventoryId: entity.inventoryId,
    checkoutItem,
    inventorySnapshot: {
      inventoryId: entity.inventoryId,
      providerInventoryId: entity.payload.providerInventoryId,
      snapshotTimestamp: "2026-03-18T12:00:00.000Z",
      pricing: checkoutItem.pricing,
      providerMetadata: checkoutItem.inventory.providerMetadata,
      bookableEntity: entity,
      availability: null,
    },
    latestResolvedInventory: {
      entity,
      checkedAt: "2026-03-18T12:00:00.000Z",
      isAvailable: true,
    } satisfies ResolvedInventoryRecord,
    travelerContext: null,
    paymentContext: {
      paymentSessionId: "pay_test",
      provider: "stripe",
      status: "authorized",
      providerPaymentIntentId: "pi_test",
      currency: "USD",
      amount: checkoutItem.pricing.totalAmountCents || 0,
      authorizedAt: "2026-03-18T12:00:00.000Z",
      metadata: {
        paymentIntentStatus: "requires_capture",
      },
    },
    idempotencyKey: "idem_test_key_123",
    currency: "USD",
    amount: checkoutItem.pricing.totalAmountCents,
    metadata: {
      checkoutItemKey: "trip-item:1:test",
    },
  };
};

test("flight booking request mapping forwards canonical and idempotent fields", () => {
  const input = buildInput("flight", "flight-default", buildFlightEntity());
  const request = mapFlightBookingRequest(
    input,
    input.latestResolvedInventory as ResolvedInventoryRecord,
  );

  assert.equal(request.idempotencyKey, "idem_test_key_123");
  assert.equal(request.itineraryId, 321);
  assert.equal(request.payment.providerPaymentIntentId, "pi_test");
  assert.equal(request.carrier, "DL");
});

test("flight booking response normalization preserves pending confirmation", () => {
  const input = buildInput("flight", "flight-default", buildFlightEntity());
  const result = mapFlightBookingResponse({
    bookingInput: input,
    requestSnapshot: {
      idempotencyKey: input.idempotencyKey,
    },
    response: {
      bookingId: "flt_123",
      recordLocator: null,
      status: "pending_supplier_confirmation",
      message: "Awaiting supplier confirmation.",
    },
    latestResolvedInventory: input.latestResolvedInventory as ResolvedInventoryRecord,
  });

  assert.equal(result.status, "pending");
  assert.equal(result.providerBookingReference, "flt_123");
  assert.equal(result.providerConfirmationCode, null);
  assert.equal(result.providerStatus, "pending_supplier_confirmation");
});

test("flight booking response normalization elevates manual review states", () => {
  const input = buildInput("flight", "flight-default", buildFlightEntity());
  const result = mapFlightBookingResponse({
    bookingInput: input,
    requestSnapshot: {
      idempotencyKey: input.idempotencyKey,
    },
    response: {
      bookingId: "flt_123",
      recordLocator: null,
      status: "requires_manual_review",
      message: "Manual review required.",
    },
    latestResolvedInventory: input.latestResolvedInventory as ResolvedInventoryRecord,
  });

  assert.equal(result.status, "requires_manual_review");
  assert.equal(result.requiresManualReview, true);
  assert.equal(result.errorCode, null);
});

test("adapter dispatch fails fast for unsupported providers", async () => {
  const input = buildInput("flight", "mystery-provider", buildFlightEntity());
  const result = await createBooking(input);

  assert.equal(result.status, "failed");
  assert.equal(result.errorCode, "UNSUPPORTED_PROVIDER");
});

test("snapshot sanitization redacts sensitive fields before persistence", () => {
  const sanitized = sanitizeBookingRequestSnapshot({
    authorization: "Bearer secret",
    payment: {
      clientSecret: "cs_test_123",
      cardNumber: "4242424242424242",
    },
    traveler: {
      email: "traveler@example.com",
      firstName: "Ada",
    },
    idempotencyKey: "idem_safe",
  });

  assert.deepEqual(sanitized, {
    payment: {
      clientSecret: "[REDACTED]",
      cardNumber: "[REDACTED]",
    },
    traveler: "[REDACTED]",
    idempotencyKey: "idem_safe",
  });
});
