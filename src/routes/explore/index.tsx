/**
 * CLAUDE-UI-022 — Production Explore page implementation.
 *
 * Approved direction from CLAUDE-UI-021 sample:
 * - Cinematic discovery hero (--ui-hero gradient, no image file)
 * - Sticky mood/theme filter bar (8 chips, replaces vibe-card grid)
 * - Editorial idea cards with --ui-hero gradient header bands
 * - Destination cards with city name overlaid on gradient header
 * - Guided mode: next steps promoted above the grid
 * - Default mode: next steps at bottom
 * - Flight search handoff panel at the bottom
 * - All filter URLs target /explore?theme=<key> etc.
 */
import { component$ } from '@builder.io/qwik'
import { useLocation } from '@builder.io/qwik-city'
import type { DocumentHead } from '@builder.io/qwik-city'
import { buildFlightsSearchPath, slugifyLocation } from '~/lib/search/flights/routing'

// ─── types ───────────────────────────────────────────────────────────────────

type ThemeKey =
  | 'beach'
  | 'mountains'
  | 'weekend-cities'
  | 'warm-weather'
  | 'luxury'
  | 'budget'
  | 'family'
  | 'solo'

type IdeaKey =
  | 'warm-places-in-march'
  | 'cheap-long-weekends'
  | 'scenic-coastal-drives'
  | 'city-breaks-with-easy-flights'
  | 'quick-mountain-escapes'

type DestinationKey = 'miami' | 'las-vegas' | 'san-diego' | 'new-york' | 'denver' | 'honolulu'

type ExploreStep = {
  title: string
  description: string
  href: string
  cta: string
}

type RouteAction = {
  label: string
  href: string
}

type ThemeOption = {
  key: ThemeKey
  label: string
  contextBanner: string
  nextStepsIntro: string
  popularTitle: string
  popularDescription: string
  destinationSlugs: DestinationKey[]
  nextSteps: ExploreStep[]
}

type IdeaOption = {
  key: IdeaKey
  title: string
  description: string
  contextBanner: string
  nextStepsIntro: string
  popularTitle: string
  popularDescription: string
  destinationSlugs: DestinationKey[]
  nextSteps: ExploreStep[]
}

type DestinationOption = {
  key: DestinationKey
  name: string
  blurb: string
  primaryLink: RouteAction
  flightLink: RouteAction
  guideLink: RouteAction
}

type ExploreContext = {
  bannerText: string | null
  nextStepsIntro: string
  nextSteps: ExploreStep[]
  destinationPriority: DestinationKey[]
  popularTitle: string
  popularDescription: string
}

// ─── url helpers ─────────────────────────────────────────────────────────────

const buildFlightsToHref = (to: string) => {
  const toSlug = slugifyLocation(to) || 'anywhere'
  return buildFlightsSearchPath('anywhere', toSlug, 'round-trip', 1)
}

const buildExploreHref = (params: {
  theme?: ThemeKey | null
  idea?: IdeaKey | null
  destination?: DestinationKey | null
}) => {
  const sp = new URLSearchParams()
  if (params.theme) sp.set('theme', params.theme)
  if (params.idea) sp.set('idea', params.idea)
  if (params.destination) sp.set('destination', params.destination)
  const q = sp.toString()
  return q ? `/explore?${q}` : '/explore'
}

// ─── themes (8) ──────────────────────────────────────────────────────────────

const VIBE_ITEMS: ThemeOption[] = [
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
        href: buildFlightsToHref('Miami'),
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
      'Cities with good mountain access and flexible trip options.',
    destinationSlugs: ['denver', 'san-diego', 'las-vegas'],
    nextSteps: [
      {
        title: 'Flights to Denver',
        description: 'Check fast air access for quick mountain basecamp planning.',
        href: buildFlightsToHref('Denver'),
        cta: 'Search flights',
      },
      {
        title: 'Quick mountain escapes',
        description: 'Move into a pre-filtered mountain idea flow for shorter trip windows.',
        href: '/explore?idea=quick-mountain-escapes',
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
        description: 'Find routes that work for quick city trips.',
        href: buildFlightsToHref('New York'),
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'warm-weather',
    label: 'Warm weather',
    contextBanner: 'Showing warm-weather trip ideas',
    nextStepsIntro:
      'Browse flights for warm-weather destinations.',
    popularTitle: 'Popular destinations for warm-weather trips',
    popularDescription: 'Destinations with beach access and mild-climate options.',
    destinationSlugs: ['honolulu', 'miami', 'san-diego'],
    nextSteps: [
      {
        title: 'Flights to Honolulu',
        description: 'Search warm-weather air options when local climate is still cold.',
        href: buildFlightsToHref('Honolulu'),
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
      'Destinations with a range of upscale options and flexible pacing.',
    destinationSlugs: ['miami', 'honolulu', 'new-york'],
    nextSteps: [
      {
        title: 'Flights to Honolulu',
        description: 'Search long-haul routes to a warm-climate destination.',
        href: buildFlightsToHref('Honolulu'),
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
        href: buildFlightsToHref('Las Vegas'),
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
      'Destinations with family-friendly access.',
    destinationSlugs: ['san-diego', 'miami', 'honolulu'],
    nextSteps: [
      {
        title: 'Flights to Orlando',
        description: 'Search route options for popular family travel windows.',
        href: buildFlightsToHref('Orlando'),
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'solo',
    label: 'Solo escapes',
    contextBanner: 'Showing solo-travel trip ideas',
    nextStepsIntro:
      'Browse flights for solo travel.',
    popularTitle: 'Popular destinations for solo escapes',
    popularDescription:
      'These destinations offer easy access.',
    destinationSlugs: ['new-york', 'miami', 'san-diego'],
    nextSteps: [
      {
        title: 'Flights to New York',
        description: 'Find routes that work for last-minute solo trips.',
        href: buildFlightsToHref('New York'),
        cta: 'Search flights',
      },
    ],
  },
]

// ─── ideas (5) ───────────────────────────────────────────────────────────────

const FLEX_IDEAS: IdeaOption[] = [
  {
    key: 'warm-places-in-march',
    title: 'Warm places in March',
    description: 'Find sunny destinations when late-winter weather is still holding on at home.',
    contextBanner: 'Showing ideas for warm places in March',
    nextStepsIntro:
      'Browse warm-weather destinations with flights ready to compare.',
    popularTitle: 'Destinations for warm places in March',
    popularDescription: 'Mild and sunny destinations for late-winter and early-spring travel.',
    destinationSlugs: ['miami', 'san-diego', 'honolulu'],
    nextSteps: [
      {
        title: 'Flights to Miami',
        description: 'Search sunny route options with broad schedule coverage.',
        href: buildFlightsToHref('Miami'),
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'cheap-long-weekends',
    title: 'Cheap long weekends',
    description: 'Compare short getaways with lower total trip cost and easy timing windows.',
    contextBanner: 'Showing ideas for cheap long weekends',
    nextStepsIntro:
      'Compare flights for a short trip without stretching the budget.',
    popularTitle: 'Destinations for cheap long weekends',
    popularDescription:
      'Cities below are good first stops when balancing cost, schedule, and flexibility.',
    destinationSlugs: ['las-vegas', 'denver', 'new-york'],
    nextSteps: [
      {
        title: 'Flights to Las Vegas',
        description: 'Find frequent routes that support long-weekend timing.',
        href: buildFlightsToHref('Las Vegas'),
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'scenic-coastal-drives',
    title: 'Scenic coastal drives',
    description: 'Plan route-first escapes with beach towns, viewpoints, and flexible stops.',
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
        href: buildFlightsToHref('Los Angeles'),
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
    description: 'Look for destinations with frequent flights and easy airport access.',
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
        description: 'Start with routes that work for quick city trips.',
        href: buildFlightsToHref('New York'),
        cta: 'Search flights',
      },
      {
        title: 'Flights to Las Vegas',
        description: 'Compare nonstop options for simpler arrivals.',
        href: buildFlightsToHref('Las Vegas'),
        cta: 'Search flights',
      },
    ],
  },
  {
    key: 'quick-mountain-escapes',
    title: 'Quick mountain escapes',
    description: 'Browse high-altitude weekend options with shorter planning lead times.',
    contextBanner: 'Showing ideas for quick mountain escapes',
    nextStepsIntro:
      'Keep lead times short by moving from mountain inspiration to direct booking paths.',
    popularTitle: 'Destinations for quick mountain escapes',
    popularDescription: 'Cities with quick mountain access and easy trip planning.',
    destinationSlugs: ['denver', 'las-vegas', 'san-diego'],
    nextSteps: [
      {
        title: 'Flights to Denver',
        description: 'Find fast routes for short mountain-focused itineraries.',
        href: buildFlightsToHref('Denver'),
        cta: 'Search flights',
      },
      {
        title: 'Browse mountain vibes',
        description: 'Switch back to mountain mood filtering for additional variants.',
        href: '/explore?theme=mountains',
        cta: 'Explore vibes',
      },
    ],
  },
]

// ─── destinations (6) ────────────────────────────────────────────────────────

const POPULAR_DESTINATIONS: DestinationOption[] = [
  {
    key: 'miami',
    name: 'Miami',
    blurb: 'Beaches and nonstop routes',
    primaryLink: { label: 'Open Miami guide', href: '/destinations/miami' },
    flightLink: { label: 'Flights', href: buildFlightsToHref('Miami') },
    guideLink: { label: 'Destination guide', href: '/destinations/miami' },
  },
  {
    key: 'las-vegas',
    name: 'Las Vegas',
    blurb: 'Short city trips',
    primaryLink: { label: 'Search Las Vegas flights', href: buildFlightsToHref('Las Vegas') },
    flightLink: { label: 'Flights', href: buildFlightsToHref('Las Vegas') },
    guideLink: { label: 'Destinations hub', href: '/destinations' },
  },
  {
    key: 'san-diego',
    name: 'San Diego',
    blurb: 'Coastal neighborhoods and mild-weather planning',
    primaryLink: { label: 'Open San Diego guide', href: '/destinations/san-diego' },
    flightLink: { label: 'Flights', href: buildFlightsToHref('San Diego') },
    guideLink: { label: 'Destination guide', href: '/destinations/san-diego' },
  },
  {
    key: 'new-york',
    name: 'New York',
    blurb: 'Quick city breaks',
    primaryLink: { label: 'Search New York flights', href: buildFlightsToHref('New York') },
    flightLink: { label: 'Flights', href: buildFlightsToHref('New York') },
    guideLink: { label: 'Destinations hub', href: '/destinations' },
  },
  {
    key: 'denver',
    name: 'Denver',
    blurb: 'Mountain access with strong weekend demand',
    primaryLink: { label: 'Search Denver flights', href: buildFlightsToHref('Denver') },
    flightLink: { label: 'Flights', href: buildFlightsToHref('Denver') },
    guideLink: { label: 'Destinations hub', href: '/destinations' },
  },
  {
    key: 'honolulu',
    name: 'Honolulu',
    blurb: 'Island escapes with warm-weather demand',
    primaryLink: { label: 'Search Honolulu flights', href: buildFlightsToHref('Honolulu') },
    flightLink: { label: 'Flights', href: buildFlightsToHref('Honolulu') },
    guideLink: { label: 'Destinations hub', href: '/destinations' },
  },
]

// ─── default next steps (no active filter) ───────────────────────────────────

const DEFAULT_NEXT_STEPS: ExploreStep[] = [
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

// ─── context helpers ──────────────────────────────────────────────────────────

const findThemeByKey = (key: string): ThemeOption | null =>
  VIBE_ITEMS.find((theme) => theme.key === key) || null

const findIdeaByKey = (key: string): IdeaOption | null =>
  FLEX_IDEAS.find((idea) => idea.key === key) || null

const findDestinationByKey = (key: string): DestinationOption | null =>
  POPULAR_DESTINATIONS.find((destination) => destination.key === key) || null

const buildDestinationSteps = (destination: DestinationOption): ExploreStep[] => [
  {
    title: `Flights to ${destination.name}`,
    description: `Search air routes that fit ${destination.name} timing and trip flexibility.`,
    href: destination.flightLink.href,
    cta: 'Search flights',
  },
  {
    title: `Guide for ${destination.name}`,
    description: 'Use destination content to align neighborhood and planning tradeoffs.',
    href: destination.guideLink.href,
    cta: 'Read guide',
  },
]

const deriveExploreContext = (
  activeTheme: ThemeOption | null,
  activeIdea: IdeaOption | null,
  activeDestination: DestinationOption | null,
): ExploreContext => {
  if (activeIdea) {
    return {
      bannerText: activeIdea.contextBanner,
      nextStepsIntro: activeIdea.nextStepsIntro,
      nextSteps: activeIdea.nextSteps,
      destinationPriority: activeIdea.destinationSlugs,
      popularTitle: activeIdea.popularTitle,
      popularDescription: activeIdea.popularDescription,
    }
  }
  if (activeTheme) {
    return {
      bannerText: activeTheme.contextBanner,
      nextStepsIntro: activeTheme.nextStepsIntro,
      nextSteps: activeTheme.nextSteps,
      destinationPriority: activeTheme.destinationSlugs,
      popularTitle: activeTheme.popularTitle,
      popularDescription: activeTheme.popularDescription,
    }
  }
  if (activeDestination) {
    return {
      bannerText: `Showing trip paths for ${activeDestination.name}`,
      nextStepsIntro: `Use ${activeDestination.name} as the planning anchor, then search flights.`,
      nextSteps: buildDestinationSteps(activeDestination),
      destinationPriority: [activeDestination.key],
      popularTitle: `Popular destination paths from ${activeDestination.name}`,
      popularDescription:
        'Keep exploring nearby planning patterns while staying grounded in the selected destination.',
    }
  }
  return {
    bannerText: null,
    nextStepsIntro:
      'Start with a flight search, or pick a destination first.',
    nextSteps: DEFAULT_NEXT_STEPS,
    destinationPriority: [],
    popularTitle: 'Popular destinations',
    popularDescription:
      'Jump into places that pair well with flexible planning.',
  }
}

const orderDestinationsByPriority = (
  items: DestinationOption[],
  priority: DestinationKey[],
): DestinationOption[] => {
  if (!priority.length) return items
  const rank = new Map(priority.map((key, i) => [key, i]))
  return [...items].sort((a, b) => {
    const aRank = rank.has(a.key) ? (rank.get(a.key) as number) : Number.MAX_SAFE_INTEGER
    const bRank = rank.has(b.key) ? (rank.get(b.key) as number) : Number.MAX_SAFE_INTEGER
    if (aRank === bRank) return 0
    return aRank - bRank
  })
}

// ─── shared styles ────────────────────────────────────────────────────────────

const FONT_DISPLAY = "'Lexend Variable',var(--system-font-family)"
const FONT_BODY = "'Poppins',var(--system-font-family)"

// ─── next step cards ──────────────────────────────────────────────────────────

const NextStepsGrid = (props: { steps: ExploreStep[] }) => (
  <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    {props.steps.map((step) => (
      <a
        key={step.href}
        href={step.href}
        class="block rounded-[var(--ui-radius)] p-5 transition hover:-translate-y-px focus:outline-none focus-visible:ring-2"
        style="background:var(--ui-surface);border:1px solid var(--ui-border);box-shadow:var(--ui-shadow-card)"
      >
        <div
          class="mb-3 h-0.5 w-8 rounded-full"
          style="background:var(--ui-primary)"
          aria-hidden="true"
        />
        <h3
          class="text-sm font-bold tracking-tight"
          style={`color:var(--ui-text);font-family:${FONT_DISPLAY}`}
        >
          {step.title}
        </h3>
        <p class="mt-1 text-xs leading-relaxed" style="color:var(--ui-text-muted)">
          {step.description}
        </p>
        <div class="mt-3 text-xs font-semibold" style="color:var(--ui-primary)">
          {step.cta} &rarr;
        </div>
      </a>
    ))}
  </div>
)

// ─── main component ───────────────────────────────────────────────────────────

export default component$(() => {
  const location = useLocation()
  const rawTheme = String(location.url.searchParams.get('theme') || '').trim().toLowerCase()
  const rawIdea = String(location.url.searchParams.get('idea') || '').trim().toLowerCase()
  const rawDestination = String(location.url.searchParams.get('destination') || '').trim().toLowerCase()

  const activeTheme = findThemeByKey(rawTheme)
  const activeIdea = findIdeaByKey(rawIdea)
  const activeDestination = findDestinationByKey(rawDestination)
  const context = deriveExploreContext(activeTheme, activeIdea, activeDestination)
  const orderedDestinations = orderDestinationsByPriority(
    POPULAR_DESTINATIONS,
    context.destinationPriority,
  )
  const isGuidedMode = context.bannerText !== null

  const heroEyebrow = isGuidedMode ? 'Explore · Guided' : 'Explore'
  const heroTitle = isGuidedMode
    ? 'Exploring trips that match your selection'
    : 'Discover where to go next'
  const heroSubtitle = isGuidedMode
    ? 'Use the suggested next steps below to move from inspiration to active trip planning.'
    : 'Browse trips by mood, season, or budget — then turn inspiration into a flight search.'

  return (
    <div style={`background:var(--ui-bg);color:var(--ui-text);font-family:${FONT_BODY}`}>

      {/* ── Cinematic hero ───────────────────────────────────────────────── */}
      <section
        class="relative isolate overflow-hidden"
        style="background-image:var(--ui-hero)"
        aria-labelledby="explore-heading"
      >
        <div
          class="absolute inset-0 -z-10"
          style="background-image:var(--ui-hero-scrim)"
          aria-hidden="true"
        />
        <div class="mx-auto max-w-6xl px-4 py-20 md:py-28">

          <nav aria-label="Breadcrumb" class="mb-6">
            <ol
              class="flex flex-wrap items-center gap-2 text-[12px]"
              style="color:rgba(255,255,255,0.65)"
            >
              <li class="flex items-center gap-2">
                <a
                  href="/"
                  class="hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  Home
                </a>
                <span aria-hidden="true">/</span>
              </li>
              <li style="color:rgba(255,255,255,0.9)" aria-current="page">
                Explore
              </li>
            </ol>
          </nav>

          <div class="max-w-2xl">
            <p
              class="text-[11px] font-bold uppercase tracking-[0.22em]"
              style="color:rgba(255,255,255,0.6)"
            >
              {heroEyebrow}
            </p>
            <h1
              id="explore-heading"
              class="mt-3 text-balance text-4xl font-bold leading-[1.05] md:text-6xl"
              style={`color:#fff;font-family:${FONT_DISPLAY}`}
            >
              {heroTitle}
            </h1>
            <p
              class="mt-4 max-w-[56ch] text-base leading-relaxed"
              style="color:rgba(255,255,255,0.82)"
            >
              {heroSubtitle}
            </p>

            {isGuidedMode && context.bannerText ? (
              <div
                class="mt-6 max-w-xl rounded-[var(--ui-radius-lg)] p-5"
                style="background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.28);backdrop-filter:blur(4px)"
              >
                <p
                  class="text-[11px] font-bold uppercase tracking-[0.15em]"
                  style="color:rgba(255,255,255,0.62)"
                >
                  Current selection
                </p>
                <p
                  class="mt-2 text-sm font-semibold"
                  style={`color:#fff;font-family:${FONT_DISPLAY}`}
                >
                  {context.bannerText}
                </p>
                <p class="mt-1 text-sm" style="color:rgba(255,255,255,0.75)">
                  Use the next steps below to move from this mood into active booking.
                </p>
                <a
                  href="/explore"
                  class="mt-4 inline-flex rounded-[var(--ui-radius)] px-4 py-2 text-sm font-semibold transition hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  style="background:#fff;color:var(--ui-text)"
                >
                  Clear selection
                </a>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* ── Sticky mood filter bar ────────────────────────────────────────── */}
      <div
        class="sticky top-0 z-20 overflow-x-auto"
        style="background:var(--ui-bg);border-bottom:1px solid var(--ui-border)"
        role="navigation"
        aria-label="Browse by mood"
      >
        <div class="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3">
          <span
            class="shrink-0 text-[11px] font-bold uppercase tracking-[0.15em]"
            style="color:var(--ui-text-muted)"
          >
            Mood
          </span>
          {VIBE_ITEMS.map((theme) => {
            const isActive = rawTheme === theme.key
            return (
              <a
                key={theme.key}
                href={buildExploreHref({ theme: theme.key })}
                class="shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1"
                style={
                  isActive
                    ? 'background:var(--ui-primary);color:var(--ui-on-primary);border:1px solid transparent'
                    : 'background:var(--ui-surface);color:var(--ui-text);border:1px solid var(--ui-border)'
                }
                aria-current={isActive ? ('page' as const) : undefined}
              >
                {theme.label}
              </a>
            )
          })}
          {rawTheme ? (
            <a
              href="/explore"
              class="shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2"
              style="background:var(--ui-surface-muted);color:var(--ui-text-muted);border:1px solid var(--ui-border)"
            >
              Clear
            </a>
          ) : null}
        </div>
      </div>

      {/* ── Guided next steps (top position) ─────────────────────────────── */}
      {isGuidedMode ? (
        <section class="mx-auto mt-10 max-w-6xl px-4">
          <h2
            class="text-2xl font-bold tracking-tight"
            style={`color:var(--ui-text);font-family:${FONT_DISPLAY}`}
          >
            Suggested next steps
          </h2>
          <p class="mt-2 max-w-[72ch] text-sm" style="color:var(--ui-text-muted)">
            {context.nextStepsIntro}
          </p>
          <NextStepsGrid steps={context.nextSteps} />
        </section>
      ) : null}

      {/* ── Trip ideas ────────────────────────────────────────────────────── */}
      <section class="mx-auto mt-12 max-w-6xl px-4">
        <h2
          class="text-2xl font-bold tracking-tight"
          style={`color:var(--ui-text);font-family:${FONT_DISPLAY}`}
        >
          Trip ideas
        </h2>
        <p class="mt-2 max-w-[72ch] text-sm" style="color:var(--ui-text-muted)">
          Use themed starters when your destination is still open.
        </p>

        <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FLEX_IDEAS.map((idea) => {
            const isActive = rawIdea === idea.key
            return (
              <a
                key={idea.key}
                href={buildExploreHref({ idea: idea.key })}
                class="group block overflow-hidden rounded-[var(--ui-radius)] transition hover:-translate-y-px focus:outline-none focus-visible:ring-2"
                style={
                  isActive
                    ? 'background:var(--ui-surface);border:2px solid var(--ui-primary);box-shadow:var(--ui-shadow-panel)'
                    : 'background:var(--ui-surface);border:1px solid var(--ui-border);box-shadow:var(--ui-shadow-card)'
                }
                aria-current={isActive ? ('page' as const) : undefined}
              >
                {/* Gradient header band */}
                <div
                  class="flex items-end px-4 pb-3"
                  style="height:80px;background-image:var(--ui-hero);border-radius:var(--ui-radius) var(--ui-radius) 0 0"
                  aria-hidden="true"
                >
                  <span
                    class="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                    style="background:rgba(255,255,255,0.2);color:rgba(255,255,255,0.9)"
                  >
                    Flexible idea
                  </span>
                </div>

                <div class="p-4">
                  <h3
                    class="text-base font-bold tracking-tight"
                    style={`color:var(--ui-text);font-family:${FONT_DISPLAY}`}
                  >
                    {idea.title}
                  </h3>
                  <p class="mt-1 text-sm leading-relaxed" style="color:var(--ui-text-muted)">
                    {idea.description}
                  </p>
                  <div class="mt-3 text-sm font-semibold" style="color:var(--ui-primary)">
                    Explore idea &rarr;
                  </div>
                </div>
              </a>
            )
          })}
        </div>
      </section>

      {/* ── Popular destinations ──────────────────────────────────────────── */}
      <section class="mx-auto mt-12 max-w-6xl px-4">
        <h2
          class="text-2xl font-bold tracking-tight"
          style={`color:var(--ui-text);font-family:${FONT_DISPLAY}`}
        >
          {context.popularTitle}
        </h2>
        <p class="mt-2 max-w-[72ch] text-sm" style="color:var(--ui-text-muted)">
          {context.popularDescription}
        </p>

        <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {orderedDestinations.map((destination) => {
            const isActive = rawDestination === destination.key
            return (
              <article
                key={destination.key}
                class="overflow-hidden rounded-[var(--ui-radius)] transition"
                style={
                  isActive
                    ? 'background:var(--ui-surface);border:2px solid var(--ui-primary);box-shadow:var(--ui-shadow-panel)'
                    : 'background:var(--ui-surface);border:1px solid var(--ui-border);box-shadow:var(--ui-shadow-card)'
                }
              >
                {/* Gradient header with city name — not aria-hidden so screen readers get the name */}
                <div
                  class="relative flex items-end justify-between px-4 pb-3"
                  style="height:72px;background-image:var(--ui-hero)"
                >
                  <span
                    class="text-xl font-bold"
                    style={`color:#fff;font-family:${FONT_DISPLAY};text-shadow:0 1px 4px rgba(0,0,0,0.4)`}
                  >
                    {destination.name}
                  </span>
                  {isActive ? (
                    <span
                      class="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide"
                      style="background:rgba(255,255,255,0.25);color:#fff"
                    >
                      In focus
                    </span>
                  ) : null}
                </div>

                <div class="p-4">
                  <p class="text-sm" style="color:var(--ui-text-muted)">
                    {destination.blurb}
                  </p>

                  {/* Quick links */}
                  <div class="mt-3 flex flex-wrap gap-2">
                    <a
                      href={destination.flightLink.href}
                      class="rounded-full px-3 py-1 text-xs font-semibold transition hover:-translate-y-px focus:outline-none focus-visible:ring-2"
                      style="background:var(--ui-surface-muted);color:var(--ui-text-secondary);border:1px solid var(--ui-border)"
                    >
                      Flights
                    </a>
                  </div>

                  {/* Primary action + Use in Explore */}
                  <div class="mt-4 flex items-center justify-between gap-2">
                    <a
                      href={destination.primaryLink.href}
                      class="text-sm font-semibold focus:outline-none focus-visible:ring-2"
                      style="color:var(--ui-primary)"
                    >
                      {destination.primaryLink.label} &rarr;
                    </a>
                    <a
                      href={buildExploreHref({ destination: destination.key })}
                      class="text-xs font-medium transition hover:underline focus:outline-none focus-visible:ring-2"
                      style="color:var(--ui-text-muted)"
                    >
                      Use in Explore
                    </a>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* ── Default next steps (bottom position) ─────────────────────────── */}
      {!isGuidedMode ? (
        <section class="mx-auto mt-12 max-w-6xl px-4">
          <h2
            class="text-2xl font-bold tracking-tight"
            style={`color:var(--ui-text);font-family:${FONT_DISPLAY}`}
          >
            Suggested next steps
          </h2>
          <p class="mt-2 max-w-[72ch] text-sm" style="color:var(--ui-text-muted)">
            {context.nextStepsIntro}
          </p>
          <NextStepsGrid steps={context.nextSteps} />
        </section>
      ) : null}

      {/* ── Flight search handoff ─────────────────────────────────────────── */}
      <section class="mx-auto mb-16 mt-14 max-w-6xl px-4">
        <div
          class="relative isolate overflow-hidden rounded-[var(--ui-radius-lg)] px-6 py-10 md:px-10"
          style="background-image:var(--ui-hero)"
        >
          <div
            class="absolute inset-0 -z-10"
            style="background-image:var(--ui-hero-scrim)"
            aria-hidden="true"
          />

          <p
            class="text-[11px] font-bold uppercase tracking-[0.2em]"
            style="color:rgba(255,255,255,0.62)"
          >
            Plan your trip
          </p>

          <h2
            class="mt-2 text-balance text-2xl font-bold md:text-3xl"
            style={`color:#fff;font-family:${FONT_DISPLAY}`}
          >
            Turn inspiration into a flight search
          </h2>

          <p class="mt-2 max-w-[56ch] text-sm leading-relaxed" style="color:rgba(255,255,255,0.8)">
            Flight search opens with filters, transparent totals, and clear policies.
          </p>

          <div class="mt-6 grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  label: 'Search Flights',
                  href: '/flights',
                  sub: 'Routes, schedules, and nonstop options',
                },
                {
                  label: 'Browse Destinations',
                  href: '/destinations',
                  sub: 'Destination guides',
                },
              ] as const
            ).map(({ label, href, sub }) => (
              <a
                key={href}
                href={href}
                class="block rounded-[var(--ui-radius)] px-5 py-4 transition hover:-translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                style="background:rgba(255,255,255,0.13);border:1px solid rgba(255,255,255,0.28)"
              >
                <div
                  class="text-base font-bold"
                  style={`color:#fff;font-family:${FONT_DISPLAY}`}
                >
                  {label}
                </div>
                <div class="mt-1 text-xs" style="color:rgba(255,255,255,0.75)">
                  {sub}
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

    </div>
  )
})

export const head: DocumentHead = ({ url }) => {
  const title = 'Explore | Andacity'
  const description =
    'Discover where to go next. Browse trips by mood, season, or budget — then turn inspiration into a flight search.'
  const canonicalHref = new URL('/explore', url.origin).href

  return {
    title,
    meta: [
      { name: 'description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonicalHref },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    ],
    links: [{ rel: 'canonical', href: canonicalHref }],
  }
}
