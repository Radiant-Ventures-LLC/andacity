// @ts-nocheck
import { resolveSeedConfig } from "../config/seed-config.js";
import { getTopTravelCities } from "../cities/top-100.js";
import {
  generateFlightsForRoute,
  getFlightRoutes,
  getFlightRouteScaleSummary,
} from "../generators/generate-flights.js";

const STORAGE_BYTES_PER_ROW = {
  countries: 420,
  regions: 420,
  cities: 720,
  airports: 520,
  airlines: 300,
  flight_routes: 360,
  flight_itineraries: 760,
  flight_segments: 260,
  flight_fares: 290,
};

const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
};

const gbFromBytes = (bytes) => {
  return bytes / 1024 / 1024 / 1024;
};

const countStorageRows = (cities, config) => {
  const countrySet = new Set();
  const regionSet = new Set();
  const airportSet = new Set();
  const airlineSet = new Set();

  for (const city of cities) {
    countrySet.add(city.country);
    regionSet.add(`${city.country}:${city.region}`);
    for (const code of city.airportCodes || []) {
      airportSet.add(code);
    }
  }

  const flightRoutes = getFlightRoutes({ seedConfig: config });
  const routeScale = getFlightRouteScaleSummary({ seedConfig: config });
  const averageAirlinesPerRoute = 5;
  for (const route of flightRoutes.slice(0, 300)) {
    const flights = generateFlightsForRoute({
      fromSlug: route.from,
      toSlug: route.to,
      itineraryType: "round-trip",
      departDate: config.horizonStartDate,
      seedConfig: config,
    });
    for (const flight of flights) {
      airlineSet.add(flight.airline);
    }
  }

  const rowCounts = {
    countries: countrySet.size,
    regions: regionSet.size,
    cities: cities.length,
    airports: airportSet.size,
    airlines: Math.max(airlineSet.size, averageAirlinesPerRoute),
    flight_routes: flightRoutes.length,
    flight_itineraries: routeScale.estimatedRows,
    flight_segments: routeScale.estimatedRows,
    flight_fares: routeScale.estimatedFareRows,
  };

  let estimatedBytes = 0;
  for (const [table, count] of Object.entries(rowCounts)) {
    estimatedBytes += (STORAGE_BYTES_PER_ROW[table] || 256) * count;
  }

  return {
    rowCounts,
    estimatedBytes,
    estimatedGb: round(gbFromBytes(estimatedBytes), 2),
  };
};

const validateFlights = (cities, config, failures) => {
  const routes = getFlightRoutes({ seedConfig: config });
  const routesByOrigin = new Map();
  const routeKeySet = new Set(routes.map((route) => route.key));
  for (const route of routes) {
    const current = routesByOrigin.get(route.from) || [];
    current.push(route);
    routesByOrigin.set(route.from, current);
  }

  for (const city of cities) {
    const cityRoutes = routesByOrigin.get(city.slug) || [];
    if (cityRoutes.length < config.flightDensity.minRoutesPerCity) {
      failures.push(
        `Flight route minimum failed for ${city.slug}: expected >=${config.flightDensity.minRoutesPerCity}, got ${cityRoutes.length}`,
      );
    }
  }

  const sampleRoutes = routes.filter((route, index) => {
    return route.isPopular || index % Math.max(1, Math.floor(routes.length / 150)) === 0;
  });

  for (const route of sampleRoutes) {
    for (const itineraryType of ["round-trip", "one-way"]) {
      const flights = generateFlightsForRoute({
        fromSlug: route.from,
        toSlug: route.to,
        itineraryType,
        departDate: config.horizonStartDate,
        seedConfig: config,
      });
      const uniqueAirlines = new Set(flights.map((flight) => flight.airline)).size;
      const uniqueWindows = new Set(
        flights.map((flight) => flight.departureWindow),
      ).size;
      const uniqueStops = new Set(flights.map((flight) => flight.stops)).size;

      if (flights.length < config.flightDensity.baseDailyItineraries) {
        failures.push(
          `Flight daily density failed for ${route.key} (${itineraryType}): expected >=${config.flightDensity.baseDailyItineraries}, got ${flights.length}`,
        );
      }
      if (route.dailyItineraries * 7 < 30) {
        failures.push(
          `Flight weekly density failed for ${route.key}: expected >=30/week, got ${route.dailyItineraries * 7}`,
        );
      }
      if (uniqueAirlines < Math.min(3, flights.length)) {
        failures.push(
          `Flight airline diversity failed for ${route.key} (${itineraryType}): expected >=3, got ${uniqueAirlines}`,
        );
      }
      if (uniqueWindows < 3) {
        failures.push(
          `Flight departure diversity failed for ${route.key} (${itineraryType}): expected >=3 windows, got ${uniqueWindows}`,
        );
      }
      if (route.distanceKm > 2000 && uniqueStops < 2) {
        failures.push(
          `Flight stop-count diversity failed for ${route.key} (${itineraryType}): expected multiple stop profiles, got ${uniqueStops}`,
        );
      }
    }
  }

  const majorCities = cities.filter((city) => city.rank <= 20);
  for (const origin of majorCities) {
    for (const destination of majorCities) {
      if (origin.slug === destination.slug) continue;
      const forwardKey = `${origin.slug}:${destination.slug}`;
      const reverseKey = `${destination.slug}:${origin.slug}`;
      if (!routeKeySet.has(forwardKey) || !routeKeySet.has(reverseKey)) {
        failures.push(
          `Round-trip feasibility failed for major pair ${origin.slug}<->${destination.slug}`,
        );
      }
    }
  }

  const routeScale = getFlightRouteScaleSummary({ seedConfig: config });
  return {
    totalDirectedRoutes: routes.length,
    minRoutesPerCity: routeScale.minRoutesPerCity,
    minPairingsPerCity: routeScale.minPairingsPerCity,
    estimatedItineraryRows: routeScale.estimatedRows,
    estimatedFareRows: routeScale.estimatedFareRows,
    sampledRoutes: sampleRoutes.length,
  };
};

export const validateSeedInventory = (options = {}) => {
  const config = resolveSeedConfig(options.seedConfig || options);
  const cities = getTopTravelCities();
  const failures = [];

  const flightSummary = validateFlights(cities, config, failures);
  const storageSummary = countStorageRows(cities, config);

  if (storageSummary.estimatedGb > config.storageTargetGb) {
    failures.push(
      `Estimated database size exceeded target: expected <=${config.storageTargetGb} GB, got ${storageSummary.estimatedGb} GB`,
    );
  }

  return {
    ok: failures.length === 0,
    failures,
    config: {
      seed: config.seed,
      cityCount: cities.length,
      horizonDays: config.horizonDays,
      horizonStartDate: config.horizonStartDate,
      horizonEndDate: config.horizonEndDate,
      supportedHorizonDays: config.supportedHorizonDays,
      storageTargetGb: config.storageTargetGb,
    },
    flights: flightSummary,
    storage: storageSummary,
  };
};

export const assertSeedInventory = (options = {}) => {
  const report = validateSeedInventory(options);
  if (!report.ok) {
    const message = [
      "Seed inventory validation failed.",
      ...report.failures.map((failure) => `- ${failure}`),
    ].join("\n");
    const error = new Error(message);
    error.report = report;
    throw error;
  }

  return report;
};
