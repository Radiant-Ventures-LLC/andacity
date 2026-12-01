import { buildFlightInventoryId } from '~/lib/inventory/inventory-id'
import type { AvailabilityConfidenceModel } from '~/lib/inventory/availability-confidence'
import {
  formatMoney,
  formatPriceQualifier,
  mergePriceDisplayMetadata,
  type PriceDisplayContract,
} from '~/lib/pricing/price-display'
import type { FlightResult } from '~/types/flights/search'
import type { SavedItem } from '~/types/save-compare/saved-item'

const FLIGHTS_VERTICAL = 'flights' as const

export const buildFlightSavedItem = (
  result: FlightResult,
  priceDisplay: PriceDisplayContract,
  href: string,
): SavedItem => {
  const resolvedHref = result.searchEntity?.href || href
  const title = result.searchEntity?.title || result.airline
  const subtitle = result.searchEntity?.subtitle || `${result.origin} → ${result.destination}`
  const inventoryId =
    result.searchEntity?.inventoryId ||
    (result.itineraryId != null
      ? buildFlightInventoryId({
          airlineCode: result.airlineCode || result.airline,
          flightNumber: result.flightNumber || String(result.itineraryId),
          departDate: result.requestedServiceDate || result.serviceDate || '1970-01-01',
          originCode: result.originCode || result.origin,
          destinationCode: result.destinationCode || result.destination,
        })
      : null)
  const price = buildPrimaryPrice(priceDisplay, result.currency)
  const availability = formatAvailabilityLabel(result.availabilityConfidence)

  return {
    id: inventoryId || result.id,
    vertical: FLIGHTS_VERTICAL,
    title,
    subtitle,
    price,
    meta: [
      buildSecondaryPrice(priceDisplay, result.currency),
      `Depart ${result.departureTime}`,
      `Arrive ${result.arrivalTime}`,
      result.duration,
      result.stopsLabel,
      result.cabinClass ? titleCaseFlightToken(result.cabinClass) : '',
    ].filter(Boolean),
    href: resolvedHref,
    compareData: {
      price: price || 'Price unavailable',
      airline: result.airline,
      route: `${result.origin} → ${result.destination}${result.requestedServiceDate ? ` · ${formatFlightDate(result.requestedServiceDate)}` : ''}`,
      schedule: `${result.departureTime} → ${result.arrivalTime}`,
      duration: result.duration,
      stops: result.stopsLabel,
      cabin: result.cabinClass ? titleCaseFlightToken(result.cabinClass) : 'See fare rules',
      availability,
    },
    tripCandidate:
      result.itineraryId != null && inventoryId
        ? {
            itemType: 'flight',
            inventoryId,
            providerInventoryId: result.itineraryId,
            startDate: result.requestedServiceDate || result.serviceDate,
            endDate: result.requestedServiceDate || result.serviceDate,
            priceCents: Math.round((priceDisplay.baseTotalAmount ?? priceDisplay.baseAmount ?? 0) * 100),
            currencyCode: result.currency,
            title,
            subtitle,
            meta: [
              `${result.departureTime} → ${result.arrivalTime}`,
              result.duration,
              result.stopsLabel,
              availability,
            ].filter(Boolean),
            metadata: mergePriceDisplayMetadata(undefined, 'flight', priceDisplay),
          }
        : undefined,
  }
}

const buildPrimaryPrice = (priceDisplay: PriceDisplayContract, currency: string) => {
  if (priceDisplay.baseTotalAmount != null) {
    return `${priceDisplay.baseTotalLabel} ${formatMoney(priceDisplay.baseTotalAmount, currency)}`
  }

  if (priceDisplay.baseAmount == null) return undefined
  return `${priceDisplay.baseLabel} ${formatMoney(priceDisplay.baseAmount, currency)} ${formatPriceQualifier(priceDisplay.baseQualifier)}`.trim()
}

const buildSecondaryPrice = (priceDisplay: PriceDisplayContract, currency: string) => {
  if (priceDisplay.baseAmount == null) return ''
  return `${priceDisplay.baseLabel} ${formatMoney(priceDisplay.baseAmount, currency)} ${formatPriceQualifier(priceDisplay.baseQualifier)}`.trim()
}

const formatAvailabilityLabel = (confidence: AvailabilityConfidenceModel | undefined) => {
  if (!confidence) return 'Check availability'
  const detail = String(confidence.detailLabel || '').trim()
  return detail ? `${confidence.label} · ${detail}` : confidence.label
}

const titleCaseFlightToken = (value: string) => {
  return String(value || '')
    .split('-')
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(' ')
}

const formatFlightDate = (value: string | undefined) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || ''
  const [year, month, day] = value.split('-').map((part) => Number.parseInt(part, 10))
  const date = new Date(Date.UTC(year, month - 1, day))

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
