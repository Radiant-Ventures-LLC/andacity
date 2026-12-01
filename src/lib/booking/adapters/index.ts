import { createFlightBooking } from "~/lib/providers/flight/booking/createBooking";
import { getFlightBooking } from "~/lib/providers/flight/booking/getBooking";
import type { BookingAdapter } from "~/types/booking-adapter";

const normalizeProviderKey = (value: string | null | undefined) =>
  String(value || "")
    .trim()
    .toLowerCase();

const flightBookingAdapter: BookingAdapter = {
  provider: "flight-default",
  vertical: "flight",
  createBooking: createFlightBooking,
  getBooking: getFlightBooking,
};

// Add new provider booking implementations here. The registry is the only dispatch seam
// the orchestration layer should know about.
export const BOOKING_ADAPTERS: Record<string, BookingAdapter> = {
  "flight-default": flightBookingAdapter,
  flight: flightBookingAdapter,
};

export const getBookingAdapter = (provider: string | null | undefined) => {
  const normalizedProvider = normalizeProviderKey(provider);
  return normalizedProvider ? BOOKING_ADAPTERS[normalizedProvider] || null : null;
};
