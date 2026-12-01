// @ts-nocheck
import { SEED_CONFIG } from "../config/seed-config.js";
import { getTopTravelCities, findTopTravelCity } from "../cities/top-100.js";
import {
  generateFlightsForRoute,
  getFlightPairingsForCity,
} from "../generators/generate-flights.js";
import { parseIsoDate, slugify } from "../fns/format.js";
import { timezoneForCity } from "../cities/timezones.js";

const TABLE_KEYS = [
  "countries",
  "regions",
  "cities",
  "airports",
  "airlines",
  "flight_routes",
  "flight_itineraries",
  "flight_segments",
  "flight_fares",
];

export const TABLE_INSERT_ORDER = TABLE_KEYS.slice();
const DEFAULT_MAX_FLIGHT_ROUTES = 1200;

const resolveConfig = (options = {}) => options.seedConfig || SEED_CONFIG;

const toCentAmount = (amount) => Math.round(Number(amount || 0) * 100);

const normalizeToken = (value) =>
  String(value || "")
    .trim()
    .toLowerCase();

const toAirportCode = (value) => {
  const m = String(value || "").match(/\(([A-Z0-9]{3})\)/);
  if (m?.[1]) return m[1];

  const token =
    String(value || "")
      .trim()
      .split(/\s+/)[0] || "";
  if (/^[A-Za-z0-9]{3}$/.test(token)) return token.toUpperCase();

  return "";
};

const airportNameFromCode = (cityName, code) => {
  return `${cityName} ${code} Airport`;
};

const toFlightDurationMinutes = (flight) => {
  const delta = Number(flight.arrivalMinutes) - Number(flight.departureMinutes);
  return delta >= 0 ? delta : delta + 1440;
};

const toIsoTimestampAtMinutes = (isoDate, totalMinutes) => {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return null;

  const date = new Date(parsed.getTime());
  date.setUTCMinutes(Number(totalMinutes || 0), 0, 0);
  return date.toISOString();
};

const addMinutesToIso = (isoTimestamp, minutes) => {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return null;

  const next = new Date(parsed.getTime() + Number(minutes || 0) * 60_000);
  return next.toISOString();
};

const haversineKm = (fromCity, toCity) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const lat1 = Number(fromCity.lat);
  const lon1 = Number(fromCity.lng);
  const lat2 = Number(toCity.lat);
  const lon2 = Number(toCity.lng);

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((6371 * c).toFixed(2));
};

const createCollector = () => {
  const tables = Object.fromEntries(TABLE_KEYS.map((key) => [key, []]));
  const seen = Object.fromEntries(TABLE_KEYS.map((key) => [key, new Set()]));

  const add = (table, dedupeKey, row) => {
    const key = String(dedupeKey || "");
    if (!key) return;
    if (seen[table].has(key)) return;

    seen[table].add(key);
    tables[table].push(row);
  };

  return {
    tables,
    add,
  };
};

const collectGeography = (collector, cityList) => {
  for (const city of cityList) {
    const countrySlug = slugify(city.country);
    const regionSlug = slugify(city.region);

    collector.add("countries", countrySlug, {
      slug: countrySlug,
      name: city.country,
      iso2: null,
      iso3: null,
    });

    collector.add("regions", `${countrySlug}:${regionSlug}`, {
      countrySlug,
      slug: regionSlug,
      code: city.region,
      name: city.region,
    });

    collector.add("cities", city.slug, {
      seedKey: `city:${city.slug}`,
      slug: city.slug,
      name: city.name,
      countrySlug,
      regionSlug,
      latitude: city.lat,
      longitude: city.lng,
      popularityRank: city.rank,
      featuredRank: city.rank,
      aliases: city.aliases || [],
    });

    for (const [index, code] of (city.airportCodes || []).entries()) {
      const airportCode = String(code || "")
        .trim()
        .toUpperCase();
      if (!airportCode) continue;

      collector.add("airports", airportCode, {
        seedKey: `airport:${airportCode}`,
        citySlug: city.slug,
        iataCode: airportCode,
        name: airportNameFromCode(city.name, airportCode),
        latitude: city.lat,
        longitude: city.lng,
        timezone: timezoneForCity(city.slug),
        isPrimary: index === 0,
      });
    }
  }
};

const collectFlightRoute = (collector, route, flights) => {
  const fromCity = findTopTravelCity(route.fromSlug);
  const toCity = findTopTravelCity(route.toSlug);
  if (!fromCity || !toCity) return;

  const serviceDate = route.departDate || SEED_CONFIG.availabilityAnchorDate;

  for (const flight of flights) {
    const originIata = toAirportCode(flight.origin);
    const destinationIata = toAirportCode(flight.destination);
    if (!originIata || !destinationIata) continue;

    const routeSeedKey = `${fromCity.slug}:${originIata}->${toCity.slug}:${destinationIata}`;
    const airlineSlug = slugify(flight.airline);
    const durationMinutes = toFlightDurationMinutes(flight);
    const departureAtUtc = toIsoTimestampAtMinutes(
      serviceDate,
      flight.departureMinutes,
    );
    const arrivalAtUtc = departureAtUtc
      ? addMinutesToIso(departureAtUtc, durationMinutes)
      : null;

    if (!departureAtUtc || !arrivalAtUtc) continue;

    collector.add("airlines", airlineSlug, {
      slug: airlineSlug,
      iataCode: null,
      name: flight.airline,
    });

    collector.add("flight_routes", routeSeedKey, {
      seedKey: routeSeedKey,
      originCitySlug: fromCity.slug,
      destinationCitySlug: toCity.slug,
      originAirportIata: originIata,
      destinationAirportIata: destinationIata,
      distanceKm: haversineKm(fromCity, toCity),
      isPopular: fromCity.rank <= 20 || toCity.rank <= 20,
    });

    const itinerarySeedKey =
      String(flight.id || "").trim() ||
      `${routeSeedKey}:${flight.airline}:${flight.departureMinutes}`;
    const itineraryNaturalKey = `${itinerarySeedKey}:${serviceDate}`;

    collector.add("flight_itineraries", itineraryNaturalKey, {
      seedKey: itinerarySeedKey,
      routeSeedKey,
      airlineSlug,
      itineraryType: route.itineraryType,
      serviceDate,
      seasonBucket: Number(flight.seedMeta?.seasonBucket || 0),
      departureAtUtc,
      arrivalAtUtc,
      departureMinutes: Number(flight.departureMinutes),
      arrivalMinutes: Number(flight.arrivalMinutes),
      departureWindow: flight.departureWindow,
      arrivalWindow: flight.arrivalWindow,
      stops: Number(flight.stops),
      durationMinutes,
      stopsLabel: flight.stopsLabel,
      cabinClass: flight.cabinClass || "economy",
      currencyCode: flight.currency || "USD",
      basePriceCents: toCentAmount(flight.price),
      seatsRemaining: 9,
    });

    collector.add("flight_segments", `${itineraryNaturalKey}:1`, {
      itineraryNaturalKey,
      segmentOrder: 1,
      originAirportIata: originIata,
      destinationAirportIata: destinationIata,
      airlineSlug,
      operatingFlightNumber: null,
      departureAtUtc,
      arrivalAtUtc,
      durationMinutes,
    });

    collector.add("flight_fares", `${itineraryNaturalKey}:standard`, {
      itineraryNaturalKey,
      fareCode: "standard",
      cabinClass: flight.cabinClass || "economy",
      priceCents: toCentAmount(flight.price),
      currencyCode: flight.currency || "USD",
      refundable: false,
      changeable: true,
      checkedBagsIncluded: 0,
      seatsRemaining: 9,
    });
  }
};

const buildFlightRequests = ({
  citySlug,
  from,
  to,
  itineraryType,
  departDate,
  maxFlightRoutes,
  seedConfig,
}) => {
  const config = resolveConfig({ seedConfig });
  if (from && to) {
    return [
      {
        fromSlug: from,
        toSlug: to,
        itineraryType: itineraryType === "one-way" ? "one-way" : "round-trip",
        departDate: departDate || config.horizonStartDate,
      },
    ];
  }

  const topCities = getTopTravelCities();
  const originCities = citySlug
    ? [findTopTravelCity(citySlug)].filter(Boolean)
    : topCities;

  const maxRoutes = Math.max(1, Number(maxFlightRoutes) || DEFAULT_MAX_FLIGHT_ROUTES);
  const requests = [];
  const seen = new Set();
  const buckets = originCities.map((origin) =>
    getFlightPairingsForCity(origin.slug)
      .filter((pairing) => pairing.seasonBucket === 0)
      .filter((pairing) =>
        itineraryType ? pairing.itineraryType === itineraryType : true,
      ),
  );
  const bucketIndexes = buckets.map(() => 0);

  while (requests.length < maxRoutes) {
    let progressed = false;

    for (let originIndex = 0; originIndex < buckets.length; originIndex += 1) {
      const pairings = buckets[originIndex] || [];
      let pairingIndex = bucketIndexes[originIndex] || 0;

      while (pairingIndex < pairings.length) {
        const pairing = pairings[pairingIndex];
        pairingIndex += 1;
        const key = `${pairing.from}:${pairing.to}:${pairing.itineraryType}`;
        if (seen.has(key)) continue;
        seen.add(key);

        requests.push({
          fromSlug: pairing.from,
          toSlug: pairing.to,
          itineraryType: pairing.itineraryType,
          departDate: departDate || config.horizonStartDate,
        });
        progressed = true;
        break;
      }

      bucketIndexes[originIndex] = pairingIndex;
      if (requests.length >= maxRoutes) break;
    }

    if (!progressed) break;
  }

  return requests;
};

const citySelection = (citySlug) => {
  if (!citySlug) return getTopTravelCities();
  const city = findTopTravelCity(citySlug);
  return city ? [city] : [];
};

export const buildPostgresSeedPayload = (options = {}) => {
  const config = resolveConfig(options);
  const vertical = normalizeToken(options.vertical || "all") || "all";
  const collector = createCollector();

  const selectedCities = citySelection(options.city);
  const allCities = getTopTravelCities();

  const includeGeography =
    vertical === "all" ||
    vertical === "cities" ||
    vertical === "geography" ||
    vertical === "flights";

  if (includeGeography) {
    collectGeography(collector, allCities);
  }

  let flightRequests = [];
  if (vertical === "all" || vertical === "flights") {
    flightRequests = buildFlightRequests({
      citySlug: options.city,
      from: options.from,
      to: options.to,
      itineraryType: options.itineraryType,
      departDate: options.departDate,
      maxFlightRoutes: options.maxFlightRoutes,
      seedConfig: config,
    });

    for (const request of flightRequests) {
      const flights = generateFlightsForRoute({
        fromSlug: request.fromSlug,
        toSlug: request.toSlug,
        itineraryType: request.itineraryType,
        departDate: request.departDate,
        seedConfig: config,
      });

      collectFlightRoute(collector, request, flights);
    }
  }

  const rowCounts = Object.fromEntries(
    TABLE_KEYS.map((table) => [table, collector.tables[table].length]),
  );

  return {
    meta: {
      seed: config.seed,
      vertical,
      sourceCities: selectedCities.map((city) => city.slug),
      generatedAt: new Date().toISOString(),
      horizonDays: config.horizonDays,
      horizonStartDate: config.horizonStartDate,
      horizonEndDate: config.horizonEndDate,
      flightRequests,
      assumptions: {
        maxFlightRoutes:
          vertical === "all" || vertical === "flights"
            ? Number(options.maxFlightRoutes) || DEFAULT_MAX_FLIGHT_ROUTES
            : 0,
      },
    },
    rowCounts,
    tables: collector.tables,
  };
};
