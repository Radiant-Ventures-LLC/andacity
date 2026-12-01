# ADR 0003: Flights-only MVP

- **Status:** Accepted 2026-12-01.
- **Date:** 2026-12-01
- **Supersedes:** the roadmap's Decision 0 (hybrid MVP) and the "Hotels and cars in the MVP" section of [ADR 0001](0001-duffel-flight-inventory.md).
- **Amends:** [ADR 0002](0002-retire-synthetic-inventory.md) (the production guard and the seed now cover flights only).

## Context

Decision 0 (2026-11-13) set a hybrid MVP: bookable flights, with hotels and cars shown beside them and made bookable at the public beta. ADR 0001 then chose Duffel for all three verticals.

Two weeks on, supplier access looks like this:

| Vertical | Supplier access on 2026-12-01 | Can we search and book it today? |
|---|---|---|
| Flights | Duffel Flights, enabled on our account. | **Yes**, in test mode (see the evidence below). |
| Hotels | Duffel Stays returns 403 "not enabled for your account". Enabling it is a sales conversation with no date. | No. |
| Cars | Duffel Cars is enabled, but test mode only has a fictional supplier at a fictional location. Live access terms are unknown. | No. |
| Packages and other combinations | Depend on hotels or cars. | No. |

Carrying hotels and cars anyway had a cost. The codebase held about 50,000 lines for them, served from generated fake inventory. The plan called for two more supplier adapters written against APIs we can't exercise, UI for items a traveler can save but not buy, checkout rules for trips that mix bookable and unbookable items, and a production guard that kept andacity.com offline until all three verticals had a supplier. All of that served a later release while the first one didn't exist yet.

## Decision

**The MVP sells flights, and nothing else.**

1. Hotels, cars, packages and every multi-vertical feature leave the product and the codebase. They are deleted, not hidden behind a flag. Git history keeps the code (last present at `5b81373`).
2. A vertical comes back only when both of these are true:
   - the flights MVP is live with real bookings, and
   - we have exercised that vertical's supplier end to end in test mode (search, price, book, cancel) and hold written terms for live access.
3. Until then we don't build adapters, schema, UI or checkout rules for it.

The rule behind the decision: **build only for a supplier we can search and book against today.**

## Evidence: Duffel Flights can carry the MVP

Probed from `andacity-dev` on 2026-12-01 with the test token, calling the REST API directly. Every order below was created in test mode and cancelled afterwards.

**Reading**

| Check | Result |
|---|---|
| Search, round trip JFK–LHR, 1 adult, economy, at most 1 connection | 1,751 offers from 18 airlines in 5.2 s. |
| Search, one way, six routes on four continents | All returned offers, in 1.1–2.7 s. 3 offers (SYD–MEL) to 114 (LHR–CDG). |
| Offer detail (`GET /air/offers/{id}`) | 0.27 s. Fresh price, expiry, and the payment deadline. |
| Seat map | Duffel Airways: 2 maps, 384 seats, 152 selectable with prices. Iberia's sandbox returned none. |
| Paid extras | Duffel Airways: a 23 kg checked bag at $20. Iberia's sandbox returned none. |

Each offer carries what a results page and a checkout need: base, tax and total; the fare brand name; the fare basis code; cabin and its marketing name; included checked and carry-on bags; Wi-Fi, power and seat pitch; change and refund rules with penalty amounts; terminals, distance and duration; marketing and operating carrier; whether a passport is required and which documents are accepted; loyalty programmes; and how long the price is guaranteed.

**Booking**

| Check | Result |
|---|---|
| Pay now (`POST /air/orders`, `instant`, paid from the Duffel balance) on Iberia's sandbox | Order created in 0.47 s with a booking reference and an e-ticket document. |
| Retrieve the order | Slices, segments, passengers, conditions and the actions available (`cancel`, `update`). |
| Cancel: quote, then confirm | Quote of the full $417.97 back to the balance, valid 60 minutes; confirmed in 0.36 s. |
| Hold, then pay later (`type: hold`, then `POST /air/payments`) on British Airways' sandbox | Held with a 3-day payment deadline and a 2-day price guarantee. Paying issued the e-ticket. Cancelled and refunded in full. |
| Pay now with a paid seat and a checked bag on Duffel Airways | $221.38 fare + $20 bag + $20 seat = $261.38. One e-ticket and two EMD documents. `change` appeared among the available actions. Cancelled and refunded in full. |

**What the probe does not prove**

- **Live access.** Everything above is test mode. Live tokens exist only after the Duffel account is activated in the dashboard, and live orders are paid from a funded balance (or through Duffel Payments). This is the one gate left between the sandbox and real bookings, and it is an account step, not an engineering one.
- **Live airline behaviour.** Test mode talks to each airline's own sandbox. Prices there aren't real, and Duffel doesn't guarantee those sandboxes. Seat maps and paid extras vary by airline, so the UI must treat both as optional.
- **Thin fields.** Aircraft type was `null` on the sampled Iberia segment and emissions came back as a placeholder. Neither is needed to sell a ticket.

**Integration rules the probe confirmed**

- One booking per offer request. A second order from the same search fails with `offer_request_already_booked`, so checkout must run its own fresh offer request.
- Offers expire about 30 minutes after the search. Checkout re-reads the offer before charging.
- A held order's price can move after the guarantee ends. Read the order for the amount due before paying.

## Consequences

- **The product is a flight booking site.** A trip holds flights. Destination and explore pages stay only where they lead into flight search.
- **Phase 6 shrinks.** Seller-of-travel registration, merchant-of-record terms for prepaid hotels and cars, and one payment across several suppliers are no longer on any critical path. They return with the vertical that needs them.
- **Production can launch on flights alone.** ADR 0002's guard blocked production while *any* vertical was seeded, which meant waiting for hotels and cars. It now checks the only vertical there is.
- **The dev demo loses its hotel and car pages** on the next deploy, along with any saved trip items that reference them.
- **Bringing a vertical back is new work.** The deleted code was written against seeded data, so a returning vertical would be rebuilt on its real supplier's shapes, using the provider-adapter and booking-adapter contracts that remain.
