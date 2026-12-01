# Guided Booking QA Suite

Repeatable post-reseed QA for practical flight booking flows and the trips they are saved to. It runs against the seeded flight inventory (`ANDACITY_FLIGHT_PROVIDER=seed`).

## Run It

Start the local app, then run:

```sh
pnpm qa:guided-booking -- --env-file .env.local
```

Useful flags:

- `--base-url http://127.0.0.1:5174`
- `--write-report docs/guided-booking-qa-baseline.md`
- `--write-json /tmp/guided-booking-qa.json`
- `--json`
- `--skip-http`

Notes:

- The harness reads `DATABASE_URL` and `PUBLIC_BASE_URL` from the chosen env file.
- If the configured localhost port is stale, the harness probes common Vite ports and uses the first reachable app.
- Prepared trips are reused by name with a `[QA]` prefix so the suite can be rerun without manual cleanup.

## What It Produces

The generated report includes three written QA scripts:

- business round trip
- budget-constrained trip
- last-minute booking

Each script includes:

- live fixture details from the current reseeded data
- runnable URLs against the current app instance
- flow steps
- expected outcomes
- prompts for trust failures
- prompts for ranking weirdness
- prompts for broken states
- prompts for friction points
- automated performance and API observations

## Coverage

The suite is intentionally scenario-driven instead of exhaustive:

- Flights: business round trip, budget, last-minute
- Trips: business round trip (a prepared trip with the outbound and return)

## Workflow

1. Rerun the harness after each reseed or stabilization change.
2. Use the generated URLs and prepared trip ids instead of ad hoc searches.
3. During the manual pass, watch `/api/analytics/events` in the browser network panel or inspect server logs for `[andacity.analytics]` entries.
4. Confirm the scenario emits the expected funnel and friction events from [booking-telemetry-taxonomy.md](/home/alden/a/andacity/docs/booking-telemetry-taxonomy.md).
5. Record manual observations directly under each scenario.
6. Promote anything critical into a follow-on implementation issue.

The current follow-on issue set is tracked in [guided-booking-follow-up-issues.md](/home/alden/a/andacity/docs/guided-booking-follow-up-issues.md).
