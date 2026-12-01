# Andacity Roadmap to MVP

_Last updated: 2026-12-01_

## Where we are

**Product.** Andacity is a Qwik/QwikCity + Postgres (Drizzle) app for booking flights. As of 2026-12-01 the MVP is **flights only** ([ADR 0003](adr/0003-flights-only-mvp.md)): hotels, car rentals and multi-vertical trip bundling are being removed from the product and the codebase. The flight loop exists end to end up to payment: search, flight pages, compare, a trip that holds flights with persisted snapshots and revalidation, checkout, a booking-run engine, Stripe PaymentIntent adapters, confirmation and itinerary pages, anonymous itinerary ownership with claim tokens, saved travelers, and a Resend notification adapter.

**Inventory.** Flights come from the Duffel sandbox on dev. Search, pricing and trip revalidation run against it. Booking through Duffel is not wired into checkout yet (Phase 2), but the API path is proven: on 2026-12-01 a sandbox probe searched, booked, paid, retrieved and cancelled orders, including a held order and one with a paid seat and bag ([ADR 0003](adr/0003-flights-only-mvp.md#evidence-duffel-flights-can-carry-the-mvp)).

**UI.** A 51-task redesign (CLAUDE-UI-001 through 051) is done. The latest work is the Baseline palette and the Ledger comparison surface.

**Environments.** dev.andacity.com runs on an OCI VM behind Cloudflare Access as a private demo. andacity.com has no production deployment.

**Repo health.** `main` is at v0.7.1. CI runs tests, lint, types and build on every PR. On 2026-12-01: 294 of 294 tests pass, the type check and production build are clean, and lint reports 0 errors.

## What MVP means

> **A traveler who has never heard of Andacity can go to andacity.com, search for a flight, book and pay for it, get a real confirmation and e-ticket by email, and come back later to view or cancel the booking. The site has to be safe to leave running with real money and real people on it.**

In practice, MVP has to include:

1. **Real, bookable flight inventory.** Duffel Flights, in live mode.
2. **A complete transaction path:** price revalidation, payment (Stripe live mode), booking with Duffel, idempotent retries, failure and refund handling, and a confirmation email.
3. **Return access:** a magic-link account (or an emailed claim link) so a booking can be found again from another device.
4. **Trust basics:** reviewed terms and privacy pages, a working support contact, clear change and refund rules per fare, and accessible checkout.
5. **Production operations:** a production host for andacity.com, backups, error monitoring and alerting, abuse protection on search and checkout, and an end-to-end booking smoke test in CI.

**Outside MVP:** hotels, car rentals, packages and any trip that combines verticals ([ADR 0003](adr/0003-flights-only-mvp.md)); loyalty and rewards; multi-currency and localization; native apps; AI trip planning; price alerts; group bookings; and a partner or affiliate dashboard.

## Decision 0: what kind of MVP

**Decision (2026-12-01): flights only.** The MVP sells flights through Duffel and nothing else. See [ADR 0003](adr/0003-flights-only-mvp.md) for the reasoning and the sandbox evidence.

The rule: **build only for a supplier we can search and book against today.** A vertical is added after the flights MVP is live, and only once its supplier has been exercised end to end in test mode and live terms are in hand.

| Date | Decision | Outcome |
|---|---|---|
| 2026-11-13 | Hybrid MVP: bookable flights, with hotels and cars as hand-offs; full booking for all three at the public beta. | Superseded. |
| 2026-11-14 | Hotels and cars searchable through Duffel in the MVP, bookable at the beta ([ADR 0001](adr/0001-duffel-flight-inventory.md), option A). | Superseded. Duffel Stays isn't enabled on our account, and Duffel Cars has no real test inventory. |
| 2026-12-01 | **Flights only.** Hotels, cars and bundling are deleted, not hidden. | **Current.** |

**What this means for the design:**
- Checkout, booking runs and payments still assume a trip can hold more than one bookable item, because a trip can hold several flight orders (for example two one-way tickets on different airlines). Nothing is built for a second vertical.
- The provider-adapter and booking-adapter contracts stay. They are how Duffel plugs in today, and how a second supplier or vertical would plug in later.

## Phases

### Phase 0: Consolidate and release what exists (≈1 week)

Goal: one trunk, green CI, an honest baseline.

- [x] Fix the 3 failing search error-sanitization tests (`b18fb1d`; raw API errors are now exposed only in development).
- [x] Merge `feat/baseline-ledger` → `dev` → `main` and tag **0.7.0**, with CHANGELOG, RELEASENOTES and README updated (2026-11-14).
- [x] CI on every PR and on pushes to `main` and `dev`: `pnpm test`, `lint`, `build.types` and `build`. The dead EC2 deploy workflows are removed.
- [x] Triage the dependency vulnerabilities (`pnpm audit`: 129 → 3, no critical left). Remaining, accepted for now:
  - `zod` 3.25.48 (high): pinned by `@builder.io/qwik-city`; no patched 3.x exists. The app doesn't use `zod`. Revisit when Qwik City moves to zod 4.
  - `minimatch` 7–10 (moderate): lint toolchain only; fixed by a typescript-eslint upgrade.
  - `esbuild` ≤0.24.2 (moderate): `drizzle-kit`'s dev-time loader only.
- [ ] Bump the GitHub Actions versions off Node 20 before the runners drop it.
- [x] Finish the canonical search-route consolidation. The legacy `/search/*` and `/cars/search/*` routes were already thin redirects to canonical routes; the unreachable legacy search stack (old query modules, mappers, results/filter/compare components, ~4.4k lines) is deleted.
- [ ] Dead-code pass on the rest of the files no route reaches (explore intent mappers, email components, small booking/ownership predicates). Decide whether each one is wired up later or deleted.
- [x] Delete the stale `CLAUDE-UI-051-baseline-ledger.patch`.
- [x] Move the obsolete AWS launch-gate reports to `docs/archive/aws-public-beta/`.
- [x] Fix the `AGENTS.md` database guidance so it matches the current environment, and point `package.json` repo URLs at `Radiant-Ventures-LLC/andacity`.
- [ ] Prune merged or abandoned `feature/new-ui-ux--*` branches.

**Exit:** `main` = v0.7.0, CI green, dev.andacity.com deployed from `main`. ✅ Met 2026-11-14: 0.7.1 is deployed from `main`, and live search and the search API were smoke-tested.

### Phase 1: Real flight inventory, and nothing else (≈3–5 weeks)

Flights:

- [x] Choose a supplier: **Duffel** ([ADR 0001](adr/0001-duffel-flight-inventory.md)).
- [x] Duffel test account and token, configured on dev (`/opt/andacity/dev.env`). dev.andacity.com serves Duffel sandbox flights.
- [x] Build the Duffel flight adapter (search, resolve, price) on the existing adapter contract, with fixture tests, and verify it against the sandbox (one-way, connections, round trips).
- [x] Persist supplier-sourced trip items (migration 0017) and revalidate them through the provider.
- [x] Map supplier offers into the canonical inventory ID scheme (segment-derived flight key), with a 5-minute offer-request cache.
- [x] Env setting to pick the flight source (`ANDACITY_FLIGHT_PROVIDER=seed|duffel`); the seed stays the default for tests and offline work.
- [x] Retire seeded flights on dev; production refuses seeded inventory ([ADR 0002](adr/0002-retire-synthetic-inventory.md)).
- [x] Prove the Duffel booking path in the sandbox before building on it: instant order, hold then pay, paid seat and bag, retrieve, cancel with refund (2026-12-01, [ADR 0003](adr/0003-flights-only-mvp.md)).

Reduce to flights only ([ADR 0003](adr/0003-flights-only-mvp.md)):

- [x] Remove hotel and car pages, navigation, home search tabs, sitemaps and social images.
- [x] Remove hotel and car search, provider adapters and inventory resolvers.
- [x] Remove trip bundling suggestions. They were the only multi-vertical feature, and their flight suggestions read the retired seed tables.
- [x] Narrow trips, checkout, booking, confirmation and itinerary to flight items.
- [x] Drop the hotel and car tables, columns and enum values, plus the hotel-guest and car-driver traveler roles and driver age (migration 0018). Tested on a copy of the dev database through `pnpm db:migrate`; it refuses to run if any booking history references a hotel or car.
- [x] Remove the hotel and car seed generators, validation scripts and package scripts.
- [x] Deploy the reduced app to dev and apply migration 0018 there (2026-12-01). Backup first: `/opt/andacity/backups/pre-flights-only-20261201T144810Z.dump`. Exit test re-run on the new build: a live Duffel flight saved to a new trip and revalidated as valid. The two flights saved on 2026-11-14 now show as unavailable because the sandbox no longer sells those itineraries. dev must keep `ANDACITY_FLIGHT_PROVIDER=duffel`: the compose file no longer turns on `ANDACITY_ALLOW_SEED_INVENTORY`.

Still open for flights:

- [ ] Hide or explain "Continue to checkout" for trips whose flights can't be booked yet (Duffel booking arrives in Phase 2).
- [ ] Show local time zones on trip item times (trip cards print bare times).
- [x] Investigate `redeploy.sh --migrate` once leaving the app on a stale image (seen 2026-11-14). Cause: the remote script arrives on stdin, and `docker compose run` read the rest of it, so the app rebuild never ran and the script still exited 0. Fixed 2026-12-01 (`run -T … </dev/null`).
- [ ] Fix trip rollback restore: `parseTripRollbackDraftInput` rejects any entry at position 0 or with a zero price, so restoring a draft appears to fail every time (found 2026-12-01; present before the flights-only change).
- [ ] Decide on components left without importers by the reduction: the shared results shell (`src/components/results/*` except `ResultsFilterGroups`), the save/compare buttons and tray, `revalidateInventoryApi`, `BookableEntityPage`. Wire them into the flight pages or delete them.
- [ ] Lint `src/lib` and `src/server`: `eslint.config.ts` ignores `**/lib` and `**/server`, so CI never lints them. Turning it on shows 5 existing errors (unused helpers, one regex escape).

**Exit:** a search on dev returns real sandbox offers, adding one to a trip and revalidating it works (✅ met 2026-11-14), and the app serves nothing but flights.

### Phase 2: Transaction completeness (≈3–4 weeks)

- [ ] Duffel booking adapter: create the order (`POST /air/orders`), retrieve it, and cancel it (quote, then confirm).
- [ ] Checkout runs its own fresh offer request and re-reads the offer before charging. Duffel books one offer per offer request, and offers expire about 30 minutes after the search.
- [ ] Decide between pay-now and hold-then-pay orders. Hold lets us confirm the seat before capturing the card; not every airline offers it.
- [ ] End-to-end checkout in Stripe test mode: PaymentIntent → Duffel order → capture, or cancel the PaymentIntent if the order fails.
- [ ] Stripe webhooks (signed) and an idempotency key on every booking execution.
- [ ] Duffel webhooks (signed) for order changes the airline makes after booking.
- [ ] Handle partial failure in trips with more than one flight order: what gets charged, refunded, or flagged for manual review.
- [ ] Cancellation and refund flow, showing each fare's change and refund rules before purchase.
- [ ] Confirmation and itinerary emails through Resend, with the booking reference and e-ticket numbers, plus failure and alert emails to ops.
- [ ] Collect the traveler details Duffel needs (title, name, date of birth, gender, email, phone; passport when the offer requires one).
- [ ] Expose fare brands (basic, main, flex) instead of collapsing to the cheapest per itinerary.

**Exit:** a scripted E2E test books a sandbox flight and gets a confirmation email, and a forced supplier failure triggers an automatic refund.

### Phase 3: Accounts and trust (≈2 weeks)

- [ ] Magic-link sign-in. Claim anonymous itineraries into an account (the ownership domain already supports claim tokens).
- [ ] Make "My Trips" account-backed, with cross-device access.
- [ ] Legal review of terms and privacy. Confirm whether selling flights needs seller-of-travel registration in the states we sell to. The earlier plan tied registration to prepaid hotels and cars at the beta; flights are now the product that takes payment, so this needs an answer before live mode.
- [ ] Support contact (a shared inbox is fine) and a booking lookup by reference plus email.
- [ ] Accessibility pass on search, checkout and confirmation (WCAG 2.1 AA).

### Phase 4: Production readiness (≈2 weeks)

- [ ] **Activate the Duffel account for live mode** and fund the balance that live orders are paid from. This is an account step in the Duffel dashboard, and it is the one gate the sandbox can't prove. Start it early.
- [ ] Replace the AWS-era root `Dockerfile` (yarn, no lockfile) with a pnpm production image based on `deploy/dev/Dockerfile`.
- [ ] Production environment for andacity.com: a managed or backed-up Postgres with point-in-time recovery, secrets management, and deploys from `main`.
- [ ] A small production data footprint: reference data only (countries, regions, cities, airports), no synthetic inventory ([ADR 0002](adr/0002-retire-synthetic-inventory.md)).
- [ ] Make reseeding safe for user data: `--reset` uses `TRUNCATE … CASCADE`, which wipes `trip_items` and everything under it.
- [ ] Error monitoring and alerting (the UI-033 integration exists; point it at production), plus uptime checks.
- [ ] Rate limiting, plus Turnstile on search bursts and checkout. Watch Duffel's search-to-book ratio (searches beyond 1500:1 are billed).
- [ ] Performance budget (Core Web Vitals) on home, search results and checkout.
- [ ] Runbook covering deploy, rollback, restore, and a Duffel outage.

### Phase 5: MVP pilot and launch

- [ ] Private pilot with 10–30 invited users on live mode, with low booking limits.
- [ ] Funnel analytics: search → add to trip → checkout → booked (the telemetry taxonomy is in `docs/booking-telemetry-taxonomy.md`).
- [ ] Chargeback and fraud handling (Stripe Radar rules and a dispute playbook).
- [ ] Servicing: cancellations, airline schedule changes, and an ops view of bookings that need manual review.
- [ ] Fix pilot findings and tag **v0.10.0 (MVP)**.

### After the MVP: more verticals

Not scheduled. A vertical is considered only when the flights MVP is live and the entry test in [ADR 0003](adr/0003-flights-only-mvp.md#decision) is met for it: its supplier exercised end to end in test mode (search, price, book, cancel), with written terms for live access.

Known state on 2026-12-01:

- **Hotels (Duffel Stays):** not enabled on our account (403). Needs a request to Duffel sales.
- **Cars (Duffel Cars):** enabled, but test mode has only a fictional supplier. Live access terms unknown.

What a second vertical brings with it, to be planned then: its supplier adapter and schema, merchant-of-record terms, servicing, and one payment across several suppliers.

## How we work

- Keep the `CLAUDE-UI-NNN` cadence (one task, one commit), but start new numbering for product work: `MVP-NNN`, grouped by phase.
- Every task ends with working code and tests. Write fewer audit and report docs: one short note per phase exit instead of one per task.
- Release from `main` at the end of each phase: v0.7 after Phase 0, v0.8 after inventory, v0.9 after transactions, and v0.10 at the MVP.
