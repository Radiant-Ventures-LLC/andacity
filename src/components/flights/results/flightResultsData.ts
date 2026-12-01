/**
 * CLAUDE-UI-016 — static data for the flight results page (production).
 * Trip handoff items only — links must be real, valid production routes.
 */

export const TRIP_HANDOFF_ITEMS: {
  title: string;
  body: string;
  cta: string;
  href: string;
}[] = [
  {
    title: "Plan what to do",
    body: "Explore destination ideas and plan what's next after you land.",
    cta: "Explore destinations",
    href: "/destinations",
  },
];
