import type { CheckoutItemSnapshot } from "~/types/checkout";
import type {
  RequiredTravelerGroup,
  TravelerRequiredFieldKey,
} from "~/types/travelers";
import { checkoutItemKeyFromSnapshot, isRecord } from "~/fns/travelers/shared";

const toPositiveInteger = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
};

const hasInternationalHint = (providerMetadata: Record<string, unknown>) => {
  const internationalFlags = [
    providerMetadata.isInternational,
    providerMetadata.international,
    providerMetadata.requiresPassport,
  ];
  if (internationalFlags.some((value) => value === true)) return true;

  const originCountry = String(providerMetadata.originCountryCode || "")
    .trim()
    .toUpperCase();
  const destinationCountry = String(
    providerMetadata.destinationCountryCode || "",
  )
    .trim()
    .toUpperCase();
  return Boolean(
    originCountry &&
      destinationCountry &&
      originCountry !== destinationCountry,
  );
};

const resolveFlightPassengerCount = (item: CheckoutItemSnapshot) => {
  const providerMetadata = isRecord(item.inventory.providerMetadata)
    ? item.inventory.providerMetadata
    : {};
  return Math.max(
    1,
    toPositiveInteger(providerMetadata.passengers) ||
      toPositiveInteger(providerMetadata.passengerCount) ||
      toPositiveInteger(providerMetadata.adults) ||
      1,
  );
};

const withKey = (
  item: CheckoutItemSnapshot,
  suffix: string,
  config: Omit<RequiredTravelerGroup, "id" | "checkoutItemKey" | "vertical">,
): RequiredTravelerGroup => {
  const checkoutItemKey = checkoutItemKeyFromSnapshot({
    tripItemId: item.tripItemId,
    inventoryId: item.inventory.inventoryId,
  });

  return {
    id: `${checkoutItemKey}:${suffix}`,
    checkoutItemKey,
    vertical: item.vertical,
    ...config,
  };
};

export const getCheckoutItemTravelerRequirements = (
  item: CheckoutItemSnapshot,
): RequiredTravelerGroup[] => {
  if (item.vertical !== "flight") return [];

  const providerMetadata = isRecord(item.inventory.providerMetadata)
    ? item.inventory.providerMetadata
    : {};
  const requiresPassport = hasInternationalHint(providerMetadata);
  const requiredFields: TravelerRequiredFieldKey[] = requiresPassport
    ? [
        "firstName",
        "lastName",
        "dateOfBirth",
        "nationality",
        "documentType",
        "documentNumber",
        "documentExpiryDate",
        "issuingCountry",
      ]
    : ["firstName", "lastName", "dateOfBirth"];

  return [
    withKey(item, "passengers", {
      role: "passenger",
      travelerType: null,
      requiredCount: resolveFlightPassengerCount(item),
      requiresPrimary: false,
      requiredFields,
      optional: false,
      title: "Flight passengers",
      description:
        "Assign one traveler profile per passenger for this itinerary.",
      metadata: {
        requiresPassport,
      },
    }),
  ];
};
