# Async-State Follow-ups

Surfaces still using local or implicit async behavior after the shared booking-state pass:

- `src/components/flights/search/FlightsSearchCard.tsx`
  Search submission still uses route navigation only; no shared pending button or recoverable inline failure surface yet.


- `src/components/save-compare/SaveButton.tsx`
  Save and unsave remain instantaneous local-storage interactions with no shared surface state if persistence fails.


- `src/components/save-compare/CompareDrawer.tsx`
  Compare tray and drawer interactions are still local-state driven and do not expose the shared async notice vocabulary.

