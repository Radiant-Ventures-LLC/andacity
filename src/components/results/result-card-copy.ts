import type { FlightSortKey } from "~/lib/search/flights/flight-sort-options";
import type { AvailabilityConfidenceModel } from "~/lib/inventory/availability-confidence";

export const buildFlightWhyThis = (
  input: {
    stops: number;
    duration: string;
    price: number;
    availabilityConfidence?: AvailabilityConfidenceModel | null;
  },
  activeSort: FlightSortKey | null | undefined,
) => {
  if (activeSort !== "recommended") return null;

  const reasons: string[] = [];

  if (input.stops === 0) {
    reasons.push("nonstop routing");
  } else if (input.stops === 1) {
    reasons.push("one-stop itinerary");
  }

  if (input.duration) {
    reasons.push(`${input.duration} travel time`);
  }

  if (input.price <= 250) {
    reasons.push("competitive fare");
  }

  if (input.availabilityConfidence?.match === "exact") {
    reasons.push("exact date match");
  }

  if (!reasons.length) {
    reasons.push("balanced fare and schedule");
  }

  return `Recommended for its ${joinReasons(reasons.slice(0, 3))}.`;
};

const joinReasons = (parts: string[]) => {
  if (parts.length <= 1) return parts[0] || "";
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
};
