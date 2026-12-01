import type { CanonicalLocation } from '~/types/location'
import {
  normalizeFlightItineraryType,
  type FlightItineraryTypeSlug,
} from '~/lib/search/flights/routing'

const appendSearchParam = (
  params: URLSearchParams,
  key: string,
  value: string | null | undefined,
) => {
  const text = String(value || '').trim()
  if (text) {
    params.set(key, text)
  }
}

const withSearchParams = (path: string, params: URLSearchParams) => {
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

const toText = (value: unknown) => {
  const text = String(value ?? '').trim()
  return text || null
}

const resolveFlightRouteCode = (location: CanonicalLocation) =>
  toText(location.airportCode || location.primaryAirportCode || location.searchSlug)?.toUpperCase() ||
  'ANY'

export const buildCanonicalFlightSearchPath = (input: {
  fromLocation: CanonicalLocation
  toLocation: CanonicalLocation
  departDate: string
  returnDate?: string | null
  itineraryType?: FlightItineraryTypeSlug | null
}) => {
  const itineraryType = normalizeFlightItineraryType(input.itineraryType)
  const fromCode = encodeURIComponent(resolveFlightRouteCode(input.fromLocation))
  const toCode = encodeURIComponent(resolveFlightRouteCode(input.toLocation))
  const departDate = encodeURIComponent(input.departDate)

  if (itineraryType === 'round-trip' && toText(input.returnDate)) {
    return `/flights/search/${fromCode}-${toCode}/${departDate}/return/${encodeURIComponent(String(input.returnDate).trim())}`
  }

  return `/flights/search/${fromCode}-${toCode}/${departDate}`
}

export type CanonicalFlightSearchHrefInput = {
  fromLocation: CanonicalLocation
  toLocation: CanonicalLocation
  itineraryType: FlightItineraryTypeSlug
  departDate: string
  returnDate?: string | null
  travelers?: string | null
  cabin?: string | null
  pageNumber?: number
}

export const buildCanonicalFlightSearchHref = (
  input: CanonicalFlightSearchHrefInput,
) => {
  const itineraryType = normalizeFlightItineraryType(input.itineraryType)
  const params = new URLSearchParams()

  params.set('itineraryType', itineraryType)
  params.set('fromLocationId', input.fromLocation.locationId)
  params.set('toLocationId', input.toLocation.locationId)
  appendSearchParam(params, 'from', input.fromLocation.displayName)
  appendSearchParam(params, 'to', input.toLocation.displayName)
  appendSearchParam(params, 'depart', input.departDate)
  appendSearchParam(
    params,
    'return',
    itineraryType === 'round-trip' ? input.returnDate : undefined,
  )
  appendSearchParam(params, 'travelers', input.travelers)
  appendSearchParam(params, 'cabin', input.cabin)

  return withSearchParams(
    buildCanonicalFlightSearchPath({
      fromLocation: input.fromLocation,
      toLocation: input.toLocation,
      departDate: input.departDate,
      returnDate: input.returnDate,
      itineraryType,
    }),
    params,
  )
}
