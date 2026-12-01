/**
 * CLAUDE-UI-021 — Explore page sample static data.
 *
 * All data mirrors the production /explore route content exactly so the sample
 * demonstrates real direction, not fabricated copy. The only intentional
 * difference: filter chip links target /dev/ui-explore (via buildSampleExploreHref)
 * so theme/idea/destination filtering works inside the dev preview.
 */

// ─── types ───────────────────────────────────────────────────────────────────

export type SampleNextStep = {
  title: string
  description: string
  href: string
  cta: string
}

export type SampleTheme = {
  key: string
  label: string
  contextBanner: string
  nextStepsIntro: string
  popularTitle: string
  popularDescription: string
  destinationSlugs: string[]
  nextSteps: SampleNextStep[]
}

export type SampleIdea = {
  key: string
  title: string
  description: string
  contextBanner: string
  nextStepsIntro: string
  popularTitle: string
  popularDescription: string
  destinationSlugs: string[]
  nextSteps: SampleNextStep[]
}

export type SampleDestination = {
  key: string
  name: string
  blurb: string
  primaryLabel: string
  primaryHref: string
  flightHref: string
  guideHref: string
}

// ─── url helpers ─────────────────────────────────────────────────────────────

export const buildSampleExploreHref = (params: {
  theme?: string | null
  idea?: string | null
  destination?: string | null
}) => {
  const sp = new URLSearchParams()
  if (params.theme) sp.set('theme', params.theme)
  if (params.idea) sp.set('idea', params.idea)
  if (params.destination) sp.set('destination', params.destination)
  const q = sp.toString()
  return q ? `/dev/ui-explore?${q}` : '/dev/ui-explore'
}

// Pre-computed flight hrefs: /search/flights/from/anywhere/to/<slug>/round-trip/1
const FLY: Record<string, string> = {
  miami: '/search/flights/from/anywhere/to/miami/round-trip/1',
  'las-vegas': '/search/flights/from/anywhere/to/las-vegas/round-trip/1',
  'san-diego': '/search/flights/from/anywhere/to/san-diego/round-trip/1',
  'new-york': '/search/flights/from/anywhere/to/new-york/round-trip/1',
  denver: '/search/flights/from/anywhere/to/denver/round-trip/1',
  honolulu: '/search/flights/from/anywhere/to/honolulu/round-trip/1',
  orlando: '/search/flights/from/anywhere/to/orlando/round-trip/1',
  'los-angeles': '/search/flights/from/anywhere/to/los-angeles/round-trip/1',
}

// ─── themes (8) ──────────────────────────────────────────────────────────────

export const SAMPLE_THEMES: SampleTheme[] = [
  {
    key: 'beach',
    label: 'Beach escapes',
    contextBanner: 'Showing beach-inspired trip ideas',
    nextStepsIntro:
      'Take this beach theme into flight search.',
    popularTitle: 'Popular destinations for beach escapes',
    popularDescription:
      'Start with beach-forward cities, then move directly into flight search.',
    destinationSlugs: ['miami', 'san-diego', 'honolulu'],
    nextSteps: [
      {
        title: 'Miami flights',
        description: 'Search flights for a beach-first city with strong nonstop options.',
        href: FLY.miami,
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'mountains',
    label: 'Mountain getaways',
    contextBanner: 'Showing mountain-inspired trip ideas',
    nextStepsIntro:
      'Start with mountain-friendly routes, then search flights.',
    popularTitle: 'Popular destinations for mountain getaways',
    popularDescription:
      'Prioritizing cities that pair well with short mountain escapes and flexible planning.',
    destinationSlugs: ['denver', 'san-diego', 'las-vegas'],
    nextSteps: [
      {
        title: 'Flights to Denver',
        description: 'Check fast air access for quick mountain basecamp planning.',
        href: FLY.denver,
        cta: 'Search flights',
      },
      {
        title: 'Quick mountain escapes',
        description: 'Move into a pre-filtered mountain idea flow for shorter trip windows.',
        href: buildSampleExploreHref({ idea: 'quick-mountain-escapes' }),
        cta: 'Explore idea',
      },
    ],
  },
  {
    key: 'weekend-cities',
    label: 'Weekend cities',
    contextBanner: 'Showing weekend-city trip ideas',
    nextStepsIntro:
      'Jump directly into flights for your city break.',
    popularTitle: 'Popular destinations for weekend city breaks',
    popularDescription:
      'These cities pair well with short lead times and flexible departure windows.',
    destinationSlugs: ['new-york', 'las-vegas', 'miami'],
    nextSteps: [
      {
        title: 'Flights to New York',
        description: 'Check high-frequency routes for fast-turn city travel.',
        href: FLY['new-york'],
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'warm-weather',
    label: 'Warm weather',
    contextBanner: 'Showing warm-weather trip ideas',
    nextStepsIntro:
      'Start from sunny-weather intent, then branch into destination-specific booking surfaces.',
    popularTitle: 'Popular destinations for warm-weather trips',
    popularDescription:
      'Prioritizing destinations that support beach or mild-climate planning.',
    destinationSlugs: ['honolulu', 'miami', 'san-diego'],
    nextSteps: [
      {
        title: 'Flights to Honolulu',
        description: 'Search warm-weather air options when local climate is still cold.',
        href: FLY.honolulu,
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'luxury',
    label: 'Luxury trips',
    contextBanner: 'Showing luxury-focused trip ideas',
    nextStepsIntro:
      'Shift from premium inspiration into practical booking paths with city and route context.',
    popularTitle: 'Popular destinations for luxury trips',
    popularDescription:
      'Starting with destinations that support upscale inventory and premium trip pacing.',
    destinationSlugs: ['miami', 'honolulu', 'new-york'],
    nextSteps: [
      {
        title: 'Flights to Honolulu',
        description: 'Search long-haul routes to a warm-climate destination.',
        href: FLY.honolulu,
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'budget',
    label: 'Budget trips',
    contextBanner: 'Showing budget-oriented trip ideas',
    nextStepsIntro:
      'Browse flights for budget-friendly destinations.',
    popularTitle: 'Popular destinations for budget trips',
    popularDescription:
      'These destinations typically support wider price spread and short-trip flexibility.',
    destinationSlugs: ['las-vegas', 'denver', 'miami'],
    nextSteps: [
      {
        title: 'Flights to Las Vegas',
        description: 'Check routes with frequent deals for short and flexible windows.',
        href: FLY['las-vegas'],
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'family',
    label: 'Family travel',
    contextBanner: 'Showing family-focused trip ideas',
    nextStepsIntro:
      'Start with family-friendly planning and move directly into flight search.',
    popularTitle: 'Popular destinations for family travel',
    popularDescription:
      'Destinations below are prioritized for practical family logistics and flexibility.',
    destinationSlugs: ['san-diego', 'miami', 'honolulu'],
    nextSteps: [
      {
        title: 'Flights to Orlando',
        description: 'Search route options for popular family travel windows.',
        href: FLY.orlando,
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'solo',
    label: 'Solo escapes',
    contextBanner: 'Showing solo-travel trip ideas',
    nextStepsIntro:
      'Move from solo-travel inspiration into clear booking paths with minimal friction.',
    popularTitle: 'Popular destinations for solo escapes',
    popularDescription:
      'These destinations offer easy access.',
    destinationSlugs: ['new-york', 'miami', 'san-diego'],
    nextSteps: [
      {
        title: 'Flights to New York',
        description: 'Search high-frequency routes that work for short notice solo trips.',
        href: FLY['new-york'],
        cta: 'Search flights',
      },
    ],
  },
]

// ─── ideas (5) ───────────────────────────────────────────────────────────────

export const SAMPLE_IDEAS: SampleIdea[] = [
  {
    key: 'warm-places-in-march',
    title: 'Warm places in March',
    description: 'Find sunny destinations when late-winter weather is still holding on at home.',
    contextBanner: 'Showing ideas for warm places in March',
    nextStepsIntro:
      'Browse warm-weather destinations with flights ready to compare.',
    popularTitle: 'Destinations for warm places in March',
    popularDescription:
      'Prioritizing mild and sunny destinations for late-winter travel windows.',
    destinationSlugs: ['miami', 'san-diego', 'honolulu'],
    nextSteps: [
      {
        title: 'Flights to Miami',
        description: 'Search sunny route options with broad schedule coverage.',
        href: FLY.miami,
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'cheap-long-weekends',
    title: 'Cheap long weekends',
    description:
      'Compare short getaways with lower total trip cost and easy timing windows.',
    contextBanner: 'Showing ideas for cheap long weekends',
    nextStepsIntro:
      'Focus on short-trip value by jumping straight into budget-aware booking surfaces.',
    popularTitle: 'Destinations for cheap long weekends',
    popularDescription:
      'Cities below are good first stops when balancing cost, schedule, and flexibility.',
    destinationSlugs: ['las-vegas', 'denver', 'new-york'],
    nextSteps: [
      {
        title: 'Flights to Las Vegas',
        description: 'Find frequent routes that support long-weekend timing.',
        href: FLY['las-vegas'],
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'scenic-coastal-drives',
    title: 'Scenic coastal drives',
    description:
      'Plan route-first escapes with beach towns, viewpoints, and flexible stops.',
    contextBanner: 'Showing ideas for scenic coastal drives',
    nextStepsIntro:
      'Find scenic coastal destinations and compare flights.',
    popularTitle: 'Destinations for scenic coastal drives',
    popularDescription:
      'These destinations support shoreline itineraries.',
    destinationSlugs: ['san-diego', 'miami', 'honolulu'],
    nextSteps: [
      {
        title: 'Flights to Los Angeles',
        description: 'Search West Coast arrivals that pair well with road routes.',
        href: FLY['los-angeles'],
        cta: 'Search flights',
      },
      {
        title: 'Explore coastal destinations',
        description: 'Browse destination guides before locking in a route.',
        href: '/destinations',
        cta: 'Browse destinations',
      },
    ],
  },
  {
    key: 'city-breaks-with-easy-flights',
    title: 'City breaks with easy flights',
    description:
      'Prioritize destinations with frequent air service and low-friction arrivals.',
    contextBanner: 'Showing ideas for city breaks with easy flights',
    nextStepsIntro:
      'Start with easy-access flights.',
    popularTitle: 'Destinations for city breaks with easy flights',
    popularDescription:
      'These cities work well when air access and quick planning are the priorities.',
    destinationSlugs: ['new-york', 'las-vegas', 'miami'],
    nextSteps: [
      {
        title: 'Flights to New York',
        description: 'Start with high-frequency routes for short city windows.',
        href: FLY['new-york'],
        cta: 'Search flights',
      },
      {
        title: 'Flights to Las Vegas',
        description: 'Compare nonstop-heavy options for low-friction arrivals.',
        href: FLY['las-vegas'],
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'quick-mountain-escapes',
    title: 'Quick mountain escapes',
    description:
      'Browse high-altitude weekend options with shorter planning lead times.',
    contextBanner: 'Showing ideas for quick mountain escapes',
    nextStepsIntro:
      'Keep lead times short by moving from mountain inspiration to direct booking paths.',
    popularTitle: 'Destinations for quick mountain escapes',
    popularDescription:
      'Prioritizing cities that support fast mountain-adjacent planning.',
    destinationSlugs: ['denver', 'las-vegas', 'san-diego'],
    nextSteps: [
      {
        title: 'Flights to Denver',
        description: 'Find fast routes for short mountain-focused itineraries.',
        href: FLY.denver,
        cta: 'Search flights',
      },
      {
        title: 'Browse mountain vibes',
        description: 'Switch back to mountain mood filtering for additional variants.',
        href: buildSampleExploreHref({ theme: 'mountains' }),
        cta: 'Explore vibes',
      },
    ],
  },
]

// ─── destinations (6) ────────────────────────────────────────────────────────

export const SAMPLE_DESTINATIONS: SampleDestination[] = [
  {
    key: 'miami',
    name: 'Miami',
    blurb: 'Beaches and nonstop routes',
    primaryLabel: 'Open Miami guide',
    primaryHref: '/destinations/miami',
    flightHref: FLY.miami,
    guideHref: '/destinations/miami',
  },
  {
    key: 'las-vegas',
    name: 'Las Vegas',
    blurb: 'Short city trips',
    primaryLabel: 'Search Las Vegas flights',
    primaryHref: FLY['las-vegas'],
    flightHref: FLY['las-vegas'],
    guideHref: '/destinations',
  },
  {
    key: 'san-diego',
    name: 'San Diego',
    blurb: 'Coastal neighborhoods and mild-weather planning',
    primaryLabel: 'Open San Diego guide',
    primaryHref: '/destinations/san-diego',
    flightHref: FLY['san-diego'],
    guideHref: '/destinations/san-diego',
  },
  {
    key: 'new-york',
    name: 'New York',
    blurb: 'Quick city breaks',
    primaryLabel: 'Search New York flights',
    primaryHref: FLY['new-york'],
    flightHref: FLY['new-york'],
    guideHref: '/destinations',
  },
  {
    key: 'denver',
    name: 'Denver',
    blurb: 'Mountain access with strong weekend demand',
    primaryLabel: 'Search Denver flights',
    primaryHref: FLY.denver,
    flightHref: FLY.denver,
    guideHref: '/destinations',
  },
  {
    key: 'honolulu',
    name: 'Honolulu',
    blurb: 'Island escapes with warm-weather demand',
    primaryLabel: 'Search Honolulu flights',
    primaryHref: FLY.honolulu,
    flightHref: FLY.honolulu,
    guideHref: '/destinations',
  },
]

// ─── default next steps (no active filter) ───────────────────────────────────

export const DEFAULT_NEXT_STEPS: SampleNextStep[] = [
  {
    title: 'Start with Flights',
    description: 'Use route and traveler filters to shape the trip from air options first.',
    href: '/flights',
    cta: 'Open Flights',
  },
  {
    title: 'Pick a destination',
    description: 'Use destination guides when you need place-first planning context.',
    href: '/destinations',
    cta: 'Browse Destinations',
  },
]
