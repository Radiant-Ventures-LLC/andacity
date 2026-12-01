# Seed Generation

The seed is deterministic and produces two things:

- **Reference data**: countries, regions, cities and airports. Always seeded; live flight inventory needs it too.
- **Synthetic flights**: airlines, routes, itineraries, segments and fares on a rolling dense horizon. Used by tests, CI and offline work (see `docs/adr/0002-retire-synthetic-inventory.md`).

## Defaults

- Seed key: `andacity-seed-v2-rolling-horizon`
- Canonical city catalog: `src/seed/cities/top-100.js` plus `src/seed/cities/additional-50.js`
- Total seeded cities: `150`
- Default horizon: `120 days`
- Supported presets: `90`, `120`, `180`

## Runtime Config

The dense horizon is centrally controlled in `src/seed/config/seed-config.js`.

Primary knobs:

- `HORIZON_DAYS`
- `HORIZON_START_DATE`
- `FLIGHT_TARGET_ROUTES_PER_CITY`
- `FLIGHT_BASE_DAILY_ITINERARIES`
- `FLIGHT_POPULAR_DAILY_ITINERARIES`

CLI overrides are available on the seed scripts with:

- `--horizon-days`
- `--anchor-date`

`--vertical` takes `all` or `flights` on `scripts/seed/postgres-seed.mjs` (`all`, `cities` or `flights` on `scripts/seed/generate.mjs`). Any other value fails.

- `all` seeds reference data and flights. It skips flights when `ANDACITY_FLIGHT_PROVIDER=duffel`, because seeded and live inventory must not mix.
- `flights` seeds reference data and flights even when Duffel is the provider. Use it for local work.

## Output Strategy

Partitioned output lives under `seed/output/`.

- `cities/catalog.json`
- `flights/pairings/{origin}.json`
- `flights/routes/{from}/{to}-{itinerary}.json`

Flights are exported as route-level files on demand. The full dense temporal horizon is materialized directly into PostgreSQL in batches instead of being written as a giant file dump.

## Commands

Generator outputs:

- `npm run seed:generate`
- `npm run seed:generate:90`
- `npm run seed:generate:120`
- `npm run seed:generate:180`
- `npm run seed:generate -- --vertical flights --from denver --to new-york --itinerary round-trip --depart 2026-06-12`

PostgreSQL regeneration:

- `npm run db:seed`
- `npm run db:seed:90`
- `npm run db:seed:120`
- `npm run db:seed:180`
- `npm run db:seed:local` (14-day horizon)
- `npm run db:seed:flights`
- `npm run db:seed:plan` (prints the validation report; needs no database)

Validation:

- `npm run db:validate:inventory`
- `node scripts/validate/inventory-density.mjs --horizon-days 120 --json`

## Notes

- Flights seed a dense route/date schedule inside the configured horizon while keeping fare variants in a separate table.
- `db:seed` defaults to `--reset` so shrinking the horizon does not leave stale rows behind. `--reset` truncates the seed tables with `CASCADE`, which also empties every table that references them, saved trips included.
