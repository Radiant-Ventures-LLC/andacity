/**
 * Shared global-shell navigation + trust copy.
 *
 * CLAUDE-UI-004: production data for the rebuilt SiteHeader/SiteFooter.
 * Every href maps to a route that exists today; no placeholder pages.
 */

export type SiteNavLink = { label: string; href: string };

/** Primary navigation — flat, top-level, no nested menus. */
export const PRIMARY_NAV: SiteNavLink[] = [
  { label: "Flights", href: "/flights" },
  { label: "Explore", href: "/explore" },
  { label: "Destinations", href: "/destinations" },
];

export const SEARCH_HREF = "/#global-search-entry";
export const SEARCH_LABEL = "Search flights";

export const FOOTER_NAV: { title: string; links: SiteNavLink[] }[] = [
  {
    title: "Book",
    links: [
      { label: "Flights", href: "/flights" },
      { label: "My Trips", href: "/my-trips" },
    ],
  },
  {
    title: "Discover",
    links: [
      { label: "Explore", href: "/explore" },
      { label: "Destinations", href: "/destinations" },
    ],
  },
  {
    title: "Plan",
    links: [
      { label: "Start a search", href: SEARCH_HREF },
      { label: "Current trip", href: "/trips" },
      { label: "Saved Travelers", href: "/travelers" },
      { label: "Sitemap", href: "/sitemap.xml" },
    ],
  },
];

/**
 * Quiet, verifiable trust copy only — no guarantees, review counts, or
 * partnership claims that the product doesn't actually back today.
 */
export const FOOTER_TRUST: string[] = [
  "Transparent total pricing",
  "Clear cancellation and fee policies",
];
