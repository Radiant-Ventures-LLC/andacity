import type {
  FlightItineraryType,
  FlightPolicySummary,
  FlightProviderMetadata,
  FlightSegmentSummary,
} from "~/types/flights/provider";

export const BOOKABLE_VERTICALS = ["flight"] as const;
export type BookableVertical = (typeof BOOKABLE_VERTICALS)[number];

export const BOOKABLE_ENTITY_SOURCES = [
  "search",
  "trip_item",
  "saved_item",
] as const;
export type BookableEntitySource = (typeof BOOKABLE_ENTITY_SOURCES)[number];

export const BOOKABLE_PRICE_SOURCES = [
  "live",
  "snapshot",
  "display_only",
] as const;
export type BookablePriceSource = (typeof BOOKABLE_PRICE_SOURCES)[number];

export type BookableEntityPrice = {
  amountCents: number | null;
  currency: string | null;
  displayText?: string | null;
};

export type BookableEntityBase<
  TVertical extends BookableVertical,
  TBookingContext extends Record<string, unknown>,
  TPayload extends Record<string, unknown>,
> = {
  inventoryId: string;
  vertical: TVertical;
  provider: string | null;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  href: string | null;
  snapshotTimestamp: string | null;
  price: BookableEntityPrice;
  bookingContext: TBookingContext;
  payload: TPayload;
};

export type FlightBookableEntityPayload = {
  source: BookableEntitySource;
  priceSource: BookablePriceSource;
  providerInventoryId: number | null;
  cabinClass: string | null;
  fareCode: string | null;
  departureAt?: string | null;
  arrivalAt?: string | null;
  itineraryType?: FlightItineraryType | null;
  policy?: FlightPolicySummary | null;
  segments?: FlightSegmentSummary[] | null;
  providerMetadata?: FlightProviderMetadata | null;
};

export type FlightBookableEntity = BookableEntityBase<
  "flight",
  {
    carrier: string | null;
    flightNumber: string | null;
    origin: string | null;
    destination: string | null;
    departDate: string | null;
  },
  FlightBookableEntityPayload
>;

export type BookableEntity = FlightBookableEntity;
