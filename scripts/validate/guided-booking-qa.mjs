import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { Client } from "pg";

const DEFAULT_ENV_FILE = ".env.local";
const DEFAULT_SCHEMA = "andacity_app";
const LOCAL_PORT_CANDIDATES = [5173, 5174, 5175, 4173];
const QA_TRIP_PREFIX = "[QA]";

const parseArgs = (argv) => {
  const args = {
    envFile: DEFAULT_ENV_FILE,
    baseUrl: "",
    schema: "",
    writeReport: "",
    writeJson: "",
    json: false,
    skipHttp: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    const value = argv[index + 1];

    if (token === "--env-file" && value) {
      args.envFile = value;
      index += 1;
      continue;
    }

    if (token === "--base-url" && value) {
      args.baseUrl = value;
      index += 1;
      continue;
    }

    if (token === "--schema" && value) {
      args.schema = value;
      index += 1;
      continue;
    }

    if (token === "--write-report" && value) {
      args.writeReport = value;
      index += 1;
      continue;
    }

    if (token === "--write-json" && value) {
      args.writeJson = value;
      index += 1;
      continue;
    }

    if (token === "--json") {
      args.json = true;
      continue;
    }

    if (token === "--skip-http") {
      args.skipHttp = true;
    }
  }

  return args;
};

const parseEnvFile = async (filePath) => {
  const text = await fs.readFile(filePath, "utf8");
  const entries = {};

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    entries[key] = value;
  }

  return entries;
};

const quoteIdent = (value) => `"${String(value).replaceAll('"', '""')}"`;

const normalizeSchema = (value) => {
  const token = String(value || DEFAULT_SCHEMA)
    .trim()
    .toLowerCase();
  return /^[a-z_][a-z0-9_]*$/.test(token) ? token : DEFAULT_SCHEMA;
};

const formatDate = (value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return date.toISOString().slice(0, 10);
};

const addDays = (value, days) => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const nextWeekday = (fromDate, weekday) => {
  const date = new Date(`${fromDate}T00:00:00Z`);
  const current = date.getUTCDay();
  const delta = (weekday - current + 7) % 7 || 7;
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
};

const minutesToClock = (value) => {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return "unknown";
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
};

const normalizeCarrierToken = (value, fallback) => {
  const text = String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9]+/g, "")
    .toUpperCase();

  return text || fallback;
};

const titleCase = (value) =>
  String(value || "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(
      (part) =>
        `${part.slice(0, 1).toUpperCase()}${part.slice(1).toLowerCase()}`,
    )
    .join(" ");

const formatMoney = (cents, currency = "USD") => {
  const amount = Number(cents || 0) / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
};

const toIsoDateLiteral = (value) => {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  const text = String(value || "").trim();
  const isoMatch = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return text;
};

const stripTrailingSlash = (value) => String(value || "").replace(/\/+$/, "");

const toFlightResultsPath = (
  originSlug,
  destinationSlug,
  itineraryType,
  query,
) => {
  const sp = new URLSearchParams();
  if (query.depart) sp.set("depart", query.depart);
  if (itineraryType === "round-trip" && query.return)
    sp.set("return", query.return);
  if (query.travelers) sp.set("travelers", query.travelers);
  if (query.cabin) sp.set("cabin", query.cabin);
  const qs = sp.toString();
  const pathValue = `/search/flights/from/${encodeURIComponent(originSlug)}/to/${encodeURIComponent(
    destinationSlug,
  )}/${itineraryType}/1`;
  return qs ? `${pathValue}?${qs}` : pathValue;
};

const withBaseUrl = (baseUrl, pathname) =>
  `${stripTrailingSlash(baseUrl)}${pathname}`;

const readJson = async (response) => {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch (error) {
    return {
      parseError: error instanceof Error ? error.message : "invalid-json",
      raw: text,
    };
  }
};

const timedFetch = async (url, options = {}) => {
  const startedAt = process.hrtime.bigint();
  const response = await fetch(url, options);
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  return {
    response,
    elapsedMs,
  };
};

const resolveReachableBaseUrl = async (requestedBaseUrl, skipHttp) => {
  if (skipHttp) {
    return {
      baseUrl: stripTrailingSlash(requestedBaseUrl),
      resolutionNote: "HTTP checks skipped by flag.",
    };
  }

  const requested = stripTrailingSlash(requestedBaseUrl);
  const candidates = [];
  if (requested) candidates.push(requested);

  if (requested.includes("localhost") || requested.includes("127.0.0.1")) {
    for (const port of LOCAL_PORT_CANDIDATES) {
      candidates.push(`http://127.0.0.1:${port}`);
      candidates.push(`http://localhost:${port}`);
    }
  }

  const seen = new Set();
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);

    try {
      const { response } = await timedFetch(`${candidate}/api/trips`);
      if (response.ok) {
        return {
          baseUrl: candidate,
          resolutionNote:
            candidate === requested
              ? "Resolved from env/config."
              : `Resolved by probing local dev ports because ${requested || "the configured base URL"} was not reachable.`,
        };
      }
    } catch {
      // Keep probing nearby local ports when the configured dev port drifts.
    }
  }

  throw new Error(
    `Unable to reach the booking app. Start the dev server and rerun with --base-url if needed (tried ${candidates.join(
      ", ",
    )}).`,
  );
};

const buildDbHelpers = (schema) => {
  const table = (name) => `${quoteIdent(schema)}.${quoteIdent(name)}`;
  return { table };
};

const queryOne = async (client, text, params = []) => {
  const result = await client.query(text, params);
  return result.rows[0] || null;
};

const queryRows = async (client, text, params = []) => {
  const result = await client.query(text, params);
  return result.rows;
};

const getCurrentDate = async (client) => {
  const row = await queryOne(client, "select current_date::text as today");
  return row?.today || formatDate(new Date().toISOString().slice(0, 10));
};

const findFlightCandidate = async (
  client,
  table,
  {
    originSlugs,
    destinationSlugs,
    startDate,
    endDate,
    itineraryType = "round-trip",
    strategy = "price",
  },
) => {
  const strategyOrder =
    strategy === "business"
      ? `
          case
            when fi.departure_minutes between 360 and 720 then 0
            else 1
          end asc,
          fi.stops asc,
          fi.departure_minutes asc,
          coalesce(ff.price_cents, fi.base_price_cents) asc
        `
      : `
          coalesce(ff.price_cents, fi.base_price_cents) asc,
          fi.stops asc,
          fi.departure_minutes asc
        `;

  return queryOne(
    client,
    `
      select
        fi.id,
        fi.service_date as "serviceDate",
        fi.itinerary_type as "itineraryType",
        fi.departure_minutes as "departureMinutes",
        fi.arrival_minutes as "arrivalMinutes",
        fi.stops,
        fi.stops_label as "stopsLabel",
        fi.cabin_class as "cabinClass",
        coalesce(ff.price_cents, fi.base_price_cents) as "priceCents",
        coalesce(ff.currency_code, fi.currency_code) as "currencyCode",
        a.name as "airlineName",
        a.iata_code as "airlineCode",
        primary_segment.operating_flight_number as "flightNumber",
        origin.slug as "originSlug",
        origin.name as "originName",
        origin_airport.iata_code as "originCode",
        destination.slug as "destinationSlug",
        destination.name as "destinationName",
        destination_airport.iata_code as "destinationCode"
      from ${table("flight_itineraries")} fi
      inner join ${table("flight_routes")} fr on fr.id = fi.route_id
      inner join ${table("cities")} origin on origin.id = fr.origin_city_id
      inner join ${table("cities")} destination on destination.id = fr.destination_city_id
      inner join ${table("airports")} origin_airport on origin_airport.id = fr.origin_airport_id
      inner join ${table("airports")} destination_airport on destination_airport.id = fr.destination_airport_id
      inner join ${table("airlines")} a on a.id = fi.airline_id
      left join ${table("flight_segments")} primary_segment
        on primary_segment.itinerary_id = fi.id
       and primary_segment.segment_order = 0
      left join ${table("flight_fares")} ff
        on ff.itinerary_id = fi.id
       and ff.fare_code = 'standard'
       and ff.cabin_class = fi.cabin_class
      where origin.slug = any($1::text[])
        and destination.slug = any($2::text[])
        and fi.itinerary_type = $3
        and fi.service_date between $4::date and $5::date
      order by
        array_position($1::text[], origin.slug),
        array_position($2::text[], destination.slug),
        fi.service_date asc,
        ${strategyOrder}
      limit 1
    `,
    [originSlugs, destinationSlugs, itineraryType, startDate, endDate],
  );
};

const findFlightAlternatives = async (
  client,
  table,
  originSlug,
  destinationSlug,
  serviceDate,
  itineraryType,
  limit = 5,
) =>
  queryRows(
    client,
    `
      select
        fi.id,
        fi.service_date as "serviceDate",
        fi.itinerary_type as "itineraryType",
        fi.departure_minutes as "departureMinutes",
        fi.arrival_minutes as "arrivalMinutes",
        fi.stops,
        fi.stops_label as "stopsLabel",
        fi.cabin_class as "cabinClass",
        coalesce(ff.price_cents, fi.base_price_cents) as "priceCents",
        coalesce(ff.currency_code, fi.currency_code) as "currencyCode",
        a.name as "airlineName",
        origin.slug as "originSlug",
        origin.name as "originName",
        destination.slug as "destinationSlug",
        destination.name as "destinationName"
      from ${table("flight_itineraries")} fi
      inner join ${table("flight_routes")} fr on fr.id = fi.route_id
      inner join ${table("cities")} origin on origin.id = fr.origin_city_id
      inner join ${table("cities")} destination on destination.id = fr.destination_city_id
      inner join ${table("airlines")} a on a.id = fi.airline_id
      left join ${table("flight_fares")} ff
        on ff.itinerary_id = fi.id
       and ff.fare_code = 'standard'
       and ff.cabin_class = fi.cabin_class
      where origin.slug = $1
        and destination.slug = $2
        and fi.itinerary_type = $3
        and fi.service_date = $4::date
      order by coalesce(ff.price_cents, fi.base_price_cents) asc, fi.stops asc, fi.departure_minutes asc
      limit $5
    `,
    [originSlug, destinationSlug, itineraryType, serviceDate, limit],
  );

const findTripIdByName = async (client, table, name) =>
  queryOne(
    client,
    `
      select id
      from ${table("trips")}
      where name = $1
      order by id desc
      limit 1
    `,
    [name],
  );

const summarizeHttp = (entry) =>
  `${entry.label}: ${entry.status} in ${entry.elapsedMs.toFixed(0)}ms`;

const normalizeFlightHtml = (html, replacements) => {
  let text = String(html || "");
  for (const replacement of replacements) {
    if (!replacement) continue;
    text = text.replaceAll(replacement, "__DATE__");
  }

  return text
    .replaceAll(/http:\/\/(127\.0\.0\.1|localhost):\d+/g, "http://local")
    .replaceAll(/<script[^>]*>[\s\S]*?<\/script>/g, "")
    .replaceAll(/data-qwik-cls="[^"]*"/g, "")
    .replaceAll(/q:slot="[^"]*"/g, "")
    .replaceAll(/\s+/g, " ")
    .trim();
};

const buildFlightFingerprint = (html, replacements) =>
  createHash("sha1")
    .update(normalizeFlightHtml(html, replacements))
    .digest("hex");

const buildFlightCandidatePayload = (flight, metadata) => ({
  itemType: "flight",
  inventoryId: [
    "flight",
    normalizeCarrierToken(
      flight.airlineCode,
      normalizeCarrierToken(flight.airlineName, "FLIGHT"),
    ),
    normalizeCarrierToken(flight.flightNumber, String(flight.id)),
    toIsoDateLiteral(flight.serviceDate),
    normalizeCarrierToken(flight.originCode, "ORIGIN"),
    normalizeCarrierToken(flight.destinationCode, "DESTINATION"),
  ].join(":"),
  providerInventoryId: Number(flight.id),
  startDate: toIsoDateLiteral(flight.serviceDate),
  endDate: toIsoDateLiteral(flight.serviceDate),
  priceCents: Number(flight.priceCents),
  currencyCode: flight.currencyCode,
  title: flight.airlineName,
  subtitle: `${flight.originName} -> ${flight.destinationName}`,
  meta: [flight.stopsLabel, titleCase(flight.cabinClass)],
  metadata,
});

const createHttpClient = (baseUrl, enabled) => {
  const fetchJson = async (pathname, init = {}) => {
    if (!enabled) {
      return {
        status: 0,
        elapsedMs: 0,
        json: null,
        pathname,
        skipped: true,
      };
    }

    const url = withBaseUrl(baseUrl, pathname);
    const headers = new Headers(init.headers || {});
    if (init.body && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }

    const { response, elapsedMs } = await timedFetch(url, {
      ...init,
      headers,
    });

    return {
      url,
      pathname,
      status: response.status,
      elapsedMs,
      json: await readJson(response),
      skipped: false,
    };
  };

  const fetchText = async (pathname) => {
    if (!enabled) {
      return {
        status: 0,
        elapsedMs: 0,
        text: "",
        pathname,
        skipped: true,
      };
    }

    const url = withBaseUrl(baseUrl, pathname);
    const { response, elapsedMs } = await timedFetch(url);
    return {
      url,
      pathname,
      status: response.status,
      elapsedMs,
      text: await response.text(),
      skipped: false,
    };
  };

  return { fetchJson, fetchText };
};

const ensureTrip = async (client, table, http, name, metadata) => {
  const existing = await findTripIdByName(client, table, name);

  if (existing?.id) {
    const current = await http.fetchJson(`/api/trips/${existing.id}`);
    const items = current.json?.trip?.items || [];
    for (const item of [...items].sort((a, b) => b.position - a.position)) {
      await http.fetchJson(`/api/trips/${existing.id}/items/${item.id}`, {
        method: "DELETE",
      });
    }

    const reset = await http.fetchJson(`/api/trips/${existing.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        name,
        status: "draft",
        metadata,
        startDate: null,
        endDate: null,
        dateSource: "auto",
      }),
    });

    return {
      trip: reset.json?.trip || current.json?.trip || null,
      reused: true,
      tripId: existing.id,
    };
  }

  const created = await http.fetchJson("/api/trips", {
    method: "POST",
    body: JSON.stringify({
      name,
      status: "draft",
      metadata,
    }),
  });

  return {
    trip: created.json?.trip || null,
    reused: false,
    tripId: created.json?.trip?.id || null,
  };
};

const addItemToTrip = async (http, tripId, candidate) =>
  http.fetchJson(`/api/trips/${tripId}/items`, {
    method: "POST",
    body: JSON.stringify(candidate),
  });

const patchTrip = async (http, tripId, payload) =>
  http.fetchJson(`/api/trips/${tripId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

const buildBusinessScenario = async (client, table, http, currentDate) => {
  const depart = nextWeekday(currentDate, 1);
  const ret = addDays(depart, 2);
  const flight = await findFlightCandidate(client, table, {
    originSlugs: ["new-york", "denver", "los-angeles"],
    destinationSlugs: ["washington-dc", "boston", "chicago", "toronto"],
    startDate: depart,
    endDate: addDays(depart, 3),
    itineraryType: "round-trip",
    strategy: "business",
  });
  if (!flight) throw new Error("Unable to resolve a business flight fixture.");

  const tripName = `${QA_TRIP_PREFIX} Business Round Trip`;
  const prepared = await ensureTrip(client, table, http, tripName, {
    qaSuite: "guided-booking",
    scenario: "business-round-trip",
  });

  const operations = [];
  if (prepared.tripId) {
    operations.push(
      await patchTrip(http, prepared.tripId, {
        startDate: depart,
        endDate: ret,
        dateSource: "manual",
      }),
    );
    operations.push(
      await addItemToTrip(
        http,
        prepared.tripId,
        buildFlightCandidatePayload(flight, {
          qaSuite: "guided-booking",
          scenario: "business-round-trip",
        }),
      ),
    );
  }

  const comparisonReturn = addDays(ret, 1);
  const flightResultsPath = toFlightResultsPath(
    flight.originSlug,
    flight.destinationSlug,
    "round-trip",
    {
      depart,
      return: ret,
      travelers: "1",
    },
  );
  const flightResultsAltPath = toFlightResultsPath(
    flight.originSlug,
    flight.destinationSlug,
    "round-trip",
    {
      depart,
      return: comparisonReturn,
      travelers: "1",
    },
  );
  const pageChecks = [
    await http.fetchText(flightResultsPath),
    await http.fetchText(flightResultsAltPath),
    ...(prepared.tripId
      ? [await http.fetchText(`/trips?trip=${prepared.tripId}`)]
      : []),
  ];

  const flightFingerprint = buildFlightFingerprint(pageChecks[0].text, [
    depart,
    ret,
    comparisonReturn,
  ]);
  const flightFingerprintAlt = buildFlightFingerprint(pageChecks[1].text, [
    depart,
    ret,
    comparisonReturn,
  ]);

  return {
    key: "business-round-trip",
    title: "Business round trip",
    coverage: ["Flights", "Trips"],
    fixture: {
      origin: flight.originName,
      destination: flight.destinationName,
      depart,
      returnDate: ret,
      flight: {
        id: flight.id,
        airline: flight.airlineName,
        departure: minutesToClock(flight.departureMinutes),
        stops: flight.stopsLabel,
        cabin: titleCase(flight.cabinClass),
        price: formatMoney(flight.priceCents, flight.currencyCode),
      },
      tripId: prepared.tripId,
    },
    urls: {
      flightResults: flightResultsPath,
      trip: prepared.tripId ? `/trips?trip=${prepared.tripId}` : "",
    },
    flowSteps: [
      `Open ${flightResultsPath} and verify the round-trip search preserves the chosen return date in the UI.`,
      `Open ${prepared.tripId ? `/trips?trip=${prepared.tripId}` : "/trips"} and confirm the flight itinerary stays coherent after the manual date pin.`,
      "Change the return date once and re-check whether result ordering or price context changes in a believable way.",
    ],
    expectedOutcomes: [
      "The route, departure date, and return date remain visible through the flight workflow.",
      "The prepared trip reflects a two-night work trip without date gaps.",
      "Changing the return date should affect result context when the itinerary is truly round-trip sensitive.",
    ],
    prompts: {
      trustFailures:
        "Call out any place where the round-trip promise feels weaker than the visible UI state.",
      rankingWeirdness:
        "Check whether early, nonstop work-friendly options are ranked sensibly against longer or pricier itineraries.",
      brokenStates:
        "Watch for trip dates collapsing back to one day or flight timing becoming inconsistent after edits.",
      frictionPoints:
        "Note every manual correction needed to keep dates aligned across flight search and the trip builder.",
      performance:
        "Record flight-results latency and note whether business edits feel sluggish.",
    },
    automated: {
      pageChecks,
      apiChecks: operations,
      probes: {
        returnDateFingerprint: flightFingerprint,
        alternateReturnDateFingerprint: flightFingerprintAlt,
        identicalAfterReturnShift: flightFingerprint === flightFingerprintAlt,
      },
    },
  };
};

const buildBudgetScenario = async (client, table, http, currentDate) => {
  const depart = addDays(currentDate, 8);
  const ret = addDays(depart, 2);
  const flight = await findFlightCandidate(client, table, {
    originSlugs: ["new-york", "denver"],
    destinationSlugs: ["washington-dc", "chicago", "las-vegas", "boston"],
    startDate: depart,
    endDate: addDays(depart, 4),
    itineraryType: "round-trip",
    strategy: "price",
  });
  if (!flight)
    throw new Error("Unable to resolve a budget-trip flight fixture.");

  const flightResultsPath = toFlightResultsPath(
    flight.originSlug,
    flight.destinationSlug,
    "round-trip",
    {
      depart,
      return: ret,
      travelers: "1",
    },
  );
  const pageChecks = [await http.fetchText(flightResultsPath)];

  return {
    key: "budget-constrained-trip",
    title: "Budget-constrained trip",
    coverage: ["Flights"],
    fixture: {
      origin: flight.originName,
      destination: flight.destinationName,
      depart,
      returnDate: ret,
      cheapestFlight: formatMoney(flight.priceCents, flight.currencyCode),
    },
    urls: {
      flightResults: flightResultsPath,
    },
    flowSteps: [
      "Start with the cheapest flight result and verify whether a slightly pricier nonstop or earlier option is surfaced clearly enough to compare.",
      "Decide whether the budget choice still feels trustworthy once fees, baggage, and change or cancellation terms are considered.",
    ],
    expectedOutcomes: [
      "Price-sorted searches expose the cheapest credible options without hiding obvious tradeoffs.",
      "Low-price options still disclose enough trust information to avoid false value signals.",
    ],
    prompts: {
      trustFailures:
        "Capture any cheap option that looks attractive until hidden fees, weak cancellation detail, or vague policies appear.",
      rankingWeirdness:
        "Note if clearly worse-value flights float above better low-cost choices.",
      brokenStates:
        "Watch for empty filter states or totals that stop matching visible price cards when sorting by price.",
      frictionPoints:
        "List any extra comparison work needed to understand whether the cheapest result is actually bookable.",
      performance:
        "Compare the price-sort load time against recommended-sort behavior.",
    },
    automated: {
      pageChecks,
      apiChecks: [],
    },
  };
};

const buildLastMinuteScenario = async (client, table, http, currentDate) => {
  const depart = addDays(currentDate, 1);
  const ret = addDays(depart, 1);
  const flight = await findFlightCandidate(client, table, {
    originSlugs: ["denver", "new-york"],
    destinationSlugs: ["chicago", "washington-dc", "las-vegas"],
    startDate: depart,
    endDate: addDays(currentDate, 3),
    itineraryType: "round-trip",
    strategy: "price",
  });
  if (!flight)
    throw new Error("Unable to resolve a last-minute flight fixture.");

  const flightResultsPath = toFlightResultsPath(
    flight.originSlug,
    flight.destinationSlug,
    "round-trip",
    {
      depart,
      return: ret,
      travelers: "1",
    },
  );
  const pageChecks = [await http.fetchText(flightResultsPath)];

  return {
    key: "last-minute-booking",
    title: "Last-minute booking",
    coverage: ["Flights"],
    fixture: {
      origin: flight.originName,
      destination: flight.destinationName,
      depart,
      returnDate: ret,
      flightPrice: formatMoney(flight.priceCents, flight.currencyCode),
    },
    urls: {
      flightResults: flightResultsPath,
    },
    flowSteps: [
      "Open the last-minute flight results and verify whether urgency increases trust detail instead of removing it.",
      "Revisit the results after one manual refresh and note whether prices, availability, and totals stay coherent.",
    ],
    expectedOutcomes: [
      "Last-minute routes still surface clear price, timing, and availability context.",
      "Refresh actions do not push the journey into broken or contradictory states.",
    ],
    prompts: {
      trustFailures:
        "Capture any place where urgency makes prices look fragile, incomplete, or misleading.",
      rankingWeirdness:
        "Note if stale-looking or multi-stop flights outrank stronger short-notice choices without explanation.",
      brokenStates:
        "Watch for refresh loops, empty-state flashes, or contradictory availability labels.",
      frictionPoints:
        "List manual retries or context switches needed to confirm the booking is still viable.",
      performance:
        "Record whether near-term searches are materially slower than medium-horizon searches.",
    },
    automated: {
      pageChecks,
      apiChecks: [],
    },
  };
};

const collectFindings = (scenarios) => {
  const findings = [];
  const business = scenarios.find(
    (entry) => entry.key === "business-round-trip",
  );
  const allApiChecks = scenarios.flatMap(
    (entry) => entry.automated.apiChecks || [],
  );
  const mutationChecks = allApiChecks.filter(
    (entry) =>
      typeof entry?.pathname === "string" &&
      (entry.pathname.includes("/items") ||
        entry.pathname.includes("/preview") ||
        entry.pathname.includes("/apply")),
  );
  const tripReadChecks = allApiChecks.filter(
    (entry) =>
      typeof entry?.pathname === "string" &&
      /^\/api\/trips\/\d+$/.test(entry.pathname),
  );

  if (business?.automated?.probes?.identicalAfterReturnShift) {
    findings.push({
      severity: "high",
      title:
        "Round-trip flight results appear insensitive to return-date changes",
      evidence:
        "The same round-trip results fingerprint was returned after shifting only the return date in the business scenario.",
      followOn:
        "Treat return date as a first-class query input all the way through result retrieval.",
      scenarios: ["Business round trip"],
    });
  }

  const slowestMutation = mutationChecks
    .slice()
    .sort((left, right) => Number(right.elapsedMs) - Number(left.elapsedMs))[0];
  const averageMutationMs =
    mutationChecks.reduce(
      (sum, entry) => sum + Number(entry.elapsedMs || 0),
      0,
    ) / Math.max(1, mutationChecks.length);
  if (slowestMutation && Number(slowestMutation.elapsedMs) >= 4000) {
    findings.push({
      severity: "high",
      title:
        "Trip edit apply latency is too high for confidence-sensitive booking flows",
      evidence: `${slowestMutation.pathname} took ${slowestMutation.elapsedMs.toFixed(
        0,
      )}ms in the prepared QA run.`,
      followOn:
        "Reduce trip mutation round-trips or move expensive recomputation off the blocking path so apply/replace stays interactive.",
      scenarios: ["Business round trip"],
    });
  }

  const averageTripReadMs =
    tripReadChecks.reduce(
      (sum, entry) => sum + Number(entry.elapsedMs || 0),
      0,
    ) / Math.max(1, tripReadChecks.length);
  if (tripReadChecks.length >= 3 && averageTripReadMs >= 1000) {
    findings.push({
      severity: "medium",
      title: "Trip detail refresh remains slow after edits",
      evidence: `Prepared trip detail fetches averaged ${averageTripReadMs.toFixed(
        0,
      )}ms across the QA run.`,
      followOn:
        "Profile trip-detail recomputation and trim repeated revalidation work on read-after-write paths.",
      scenarios: ["Business round trip"],
    });
  }

  if (mutationChecks.length >= 4 && averageMutationMs >= 1800) {
    findings.push({
      severity: "medium",
      title:
        "Trip edits are consistently multi-second, not just the single slowest apply",
      evidence: `Trip mutation endpoints averaged ${averageMutationMs.toFixed(
        0,
      )}ms across add, preview, and apply requests.`,
      followOn:
        "Set an interaction budget for trip edits and instrument the slowest repository paths so future stabilization work has a measurable target.",
      scenarios: ["Business round trip"],
    });
  }

  return findings;
};

const renderMarkdown = (report) => {
  const lines = [
    "# Guided Booking QA Suite",
    "",
    `Generated: ${report.generatedAt}`,
    `Env file: \`${report.envFile}\``,
    `Database schema: \`${report.schema}\``,
    `Resolved base URL: \`${report.baseUrl}\``,
    `Base URL resolution: ${report.baseUrlResolution}`,
    `Seed horizon observed: ${report.horizon.start} -> ${report.horizon.end}`,
    "",
    "## How To Use",
    "",
    "1. Start the Andacity app locally.",
    "2. Run this harness to refresh live fixtures after a reseed.",
    "3. Execute the scenarios below against the generated URLs and prepared trip ids.",
    "4. Append manual observations in the trust, ranking, broken-state, friction, and performance slots.",
    "",
  ];

  if (report.findings.length) {
    lines.push("## Critical Follow-on Issues", "");
    for (const finding of report.findings) {
      lines.push(`- ${finding.severity.toUpperCase()}: ${finding.title}`);
      lines.push(`  Evidence: ${finding.evidence}`);
      lines.push(`  Follow-on: ${finding.followOn}`);
      lines.push(`  Scenarios: ${finding.scenarios.join(", ")}`);
    }
    lines.push("");
  } else {
    lines.push(
      "## Critical Follow-on Issues",
      "",
      "- No automated critical failures were detected in this run.",
      "",
    );
  }

  lines.push("## Scenarios", "");

  for (const scenario of report.scenarios) {
    lines.push(`### ${scenario.title}`, "");
    lines.push(`Coverage: ${scenario.coverage.join(", ")}`);
    lines.push("");
    lines.push("Fixture:");
    for (const [key, value] of Object.entries(scenario.fixture)) {
      if (value == null || value === "") continue;
      if (typeof value === "object" && !Array.isArray(value)) {
        lines.push(`- ${key}: ${JSON.stringify(value)}`);
      } else {
        lines.push(`- ${key}: ${value}`);
      }
    }
    lines.push("");
    lines.push("URLs:");
    for (const [key, value] of Object.entries(scenario.urls)) {
      if (!value) continue;
      lines.push(`- ${key}: ${withBaseUrl(report.baseUrl, value)}`);
    }
    lines.push("");
    lines.push("Flow steps:");
    scenario.flowSteps.forEach((step, index) => {
      lines.push(`${index + 1}. ${step}`);
    });
    lines.push("");
    lines.push("Expected outcomes:");
    scenario.expectedOutcomes.forEach((entry) => {
      lines.push(`- ${entry}`);
    });
    lines.push("");
    lines.push("Observation prompts:");
    lines.push(`- Trust failures: ${scenario.prompts.trustFailures}`);
    lines.push(`- Ranking weirdness: ${scenario.prompts.rankingWeirdness}`);
    lines.push(`- Broken states: ${scenario.prompts.brokenStates}`);
    lines.push(`- Friction points: ${scenario.prompts.frictionPoints}`);
    lines.push(`- Performance observations: ${scenario.prompts.performance}`);
    lines.push("");
    lines.push("Automated observations:");
    for (const entry of scenario.automated.pageChecks || []) {
      lines.push(
        `- ${summarizeHttp({ label: entry.pathname, status: entry.status, elapsedMs: entry.elapsedMs })}`,
      );
    }
    for (const entry of scenario.automated.apiChecks || []) {
      if (!entry || entry.skipped) continue;
      lines.push(
        `- ${summarizeHttp({
          label: entry.pathname || "api",
          status: entry.status,
          elapsedMs: entry.elapsedMs,
        })}`,
      );
    }
    if (scenario.automated.probes) {
      for (const [key, value] of Object.entries(scenario.automated.probes)) {
        lines.push(`- ${key}: ${value}`);
      }
    }
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const envEntries = await parseEnvFile(path.resolve(args.envFile));
  const databaseUrl =
    process.env.DATABASE_URL ||
    envEntries.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    envEntries.POSTGRES_URL;

  if (!databaseUrl) {
    throw new Error(`DATABASE_URL is missing from ${args.envFile}.`);
  }

  const requestedBaseUrl =
    args.baseUrl ||
    process.env.PUBLIC_BASE_URL ||
    envEntries.PUBLIC_BASE_URL ||
    "http://127.0.0.1:5173";
  const schema = normalizeSchema(
    args.schema ||
      process.env.DB_SCHEMA ||
      envEntries.DB_SCHEMA ||
      DEFAULT_SCHEMA,
  );
  const resolvedBase = await resolveReachableBaseUrl(
    requestedBaseUrl,
    args.skipHttp,
  );
  const http = createHttpClient(resolvedBase.baseUrl, !args.skipHttp);
  const client = new Client({
    connectionString: databaseUrl,
  });

  await client.connect();

  try {
    const { table } = buildDbHelpers(schema);
    const currentDate = await getCurrentDate(client);
    const horizon = await queryOne(
      client,
      `
        select
          min(service_date)::text as start,
          max(service_date)::text as end
        from ${table("flight_itineraries")}
      `,
    );

    const scenarios = [];
    scenarios.push(
      await buildBusinessScenario(client, table, http, currentDate),
    );
    scenarios.push(await buildBudgetScenario(client, table, http, currentDate));
    scenarios.push(
      await buildLastMinuteScenario(client, table, http, currentDate),
    );

    const report = {
      generatedAt: new Date().toISOString(),
      envFile: args.envFile,
      schema,
      baseUrl: resolvedBase.baseUrl,
      baseUrlResolution: resolvedBase.resolutionNote,
      horizon: {
        start: horizon?.start || currentDate,
        end: horizon?.end || currentDate,
      },
      scenarios,
      findings: collectFindings(scenarios),
    };

    const markdown = renderMarkdown(report);

    if (args.writeReport) {
      await fs.writeFile(path.resolve(args.writeReport), markdown, "utf8");
    }

    if (args.writeJson) {
      await fs.writeFile(
        path.resolve(args.writeJson),
        `${JSON.stringify(report, null, 2)}\n`,
        "utf8",
      );
    }

    if (args.json) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      return;
    }

    process.stdout.write(markdown);
  } finally {
    await client.end();
  }
};

main().catch((error) => {
  const message =
    error instanceof Error ? error.stack || error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
