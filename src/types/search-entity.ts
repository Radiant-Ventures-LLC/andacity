import type {
  FlightItineraryType,
  FlightPolicySummary,
  FlightProviderMetadata,
  FlightSegmentSummary,
} from "~/types/flights/provider";

export type SearchVertical = "flight";

export type SearchEntityPrice = {
  amountCents: number | null;
  currency: string | null;
  displayText?: string | null;
};

export type FlightSearchEntityPayload = {
  providerInventoryId: number | null;
  airlineCode: string | null;
  flightNumber: string | null;
  departDate: string | null;
  originCode: string | null;
  destinationCode: string | null;
  cabinClass?: string | null;
  fareCode?: string | null;
  departureAt?: string | null;
  arrivalAt?: string | null;
  itineraryType?: FlightItineraryType | null;
  policy?: FlightPolicySummary | null;
  segments?: FlightSegmentSummary[] | null;
  providerMetadata?: FlightProviderMetadata | null;
};

export type SearchEntityBase<
  TVertical extends SearchVertical,
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> = {
  inventoryId: string;
  vertical: TVertical;
  provider: string | null;
  snapshotTimestamp: string | null;
  price: SearchEntityPrice;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  href: string | null;
  bookableSnapshot?: import("~/types/bookable-entity").BookableEntity | null;
  payload: TPayload;
};

export type FlightSearchEntity<
  TPayload extends Record<string, unknown> = FlightSearchEntityPayload,
> = SearchEntityBase<"flight", TPayload> & {
  route: {
    origin: string | null;
    destination: string | null;
    departDate: string | null;
  };
  metadata: {
    carrier?: string | null;
    flightNumber?: string | null;
    stops?: number | null;
    durationMinutes?: number | null;
  };
};

export type SearchEntity<
  TPayload extends Record<string, unknown> = Record<string, unknown>,
> = FlightSearchEntity<TPayload>;
