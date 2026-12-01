export const DESTINATIONS: Destination[] = [
  {
    slug: 'miami',
    name: 'Miami',
    query: 'Miami, FL',
    airportCode: 'MIA',
    bestFor: ['Beach', 'Nightlife', 'Food'],
    neighborhoods: [
      { slug: 'south-beach', name: 'South Beach', blurb: 'Iconic beach scene, walkable, high energy' },
      { slug: 'downtown', name: 'Downtown', blurb: 'Convenient transit and dining' },
      { slug: 'wynwood', name: 'Wynwood', blurb: 'Art district, creative vibe' },
      { slug: 'coconut-grove', name: 'Coconut Grove', blurb: 'Quieter, leafy' },
    ],
    faq: [
      { q: 'Which Miami neighborhood fits my trip?', a: 'South Beach for walkability and energy, Downtown for convenience, Wynwood for boutique vibes.' },
      { q: 'When is Miami most expensive?', a: 'Peak season is typically winter through early spring. Prices rise around holidays and major events.' },
    ],
  },
  {
    slug: 'san-diego',
    name: 'San Diego',
    query: 'San Diego, CA',
    airportCode: 'SAN',
    bestFor: ['Waterfront', 'Family', 'Outdoor'],
    neighborhoods: [
      { slug: 'gaslamp', name: 'Gaslamp Quarter', blurb: 'Central, nightlife, easy access to dining' },
      { slug: 'la-jolla', name: 'La Jolla', blurb: 'Scenic coast, quieter' },
      { slug: 'mission-beach', name: 'Mission Beach', blurb: 'Beachfront fun, lively boardwalk' },
      { slug: 'little-italy', name: 'Little Italy', blurb: 'Food-centric, walkable, charming' },
    ],
    faq: [
      { q: 'Which San Diego neighborhood fits my trip?', a: 'Gaslamp for central access, La Jolla for coastal calm, Mission Beach for beachfront energy.' },
    ],
  },
]

export const DESTINATIONS_BY_SLUG: Record<string, Destination> = Object.fromEntries(
  DESTINATIONS.map((d) => [d.slug, d])
) as Record<string, Destination>

/* -----------------------------
   Types
----------------------------- */

export type Destination = {
  slug: string
  name: string
  query: string
  airportCode: string
  bestFor: string[]
  neighborhoods: { slug: string; name: string; blurb: string }[]
  faq: { q: string; a: string }[]
}
