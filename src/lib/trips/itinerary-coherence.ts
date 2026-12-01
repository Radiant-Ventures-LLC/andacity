import type { TripItemType, TripItemValidityStatus, TripValidationIssue } from '~/types/trips/trip'

export type TripItineraryValidationItem = {
  id: number
  itemType: TripItemType
  position: number
  title: string
  startDate: string | null
  endDate: string | null
  startCityId: number | null
  endCityId: number | null
  startCityName: string | null
  endCityName: string | null
  availabilityStatus: TripItemValidityStatus
  liveFlightServiceDate: string | null
  liveFlightDepartureAt: string | null
  liveFlightArrivalAt: string | null
}

export type TripItineraryValidationInput = {
  tripStartDate: string | null
  tripEndDate: string | null
  items: TripItineraryValidationItem[]
}

export type TripItineraryValidationResult = {
  issues: TripValidationIssue[]
}

const getFlightDay = (item: TripItineraryValidationItem) => item.startDate || item.liveFlightServiceDate

const hasInvalidDateRange = (item: TripItineraryValidationItem) => {
  if (!item.startDate || !item.endDate) return false
  return item.endDate < item.startDate
}

const makeIssue = (
  code: string,
  severity: TripValidationIssue['severity'],
  message: string,
  itemId?: number,
  relatedItemIds?: number[],
): TripValidationIssue => ({
  code,
  scope: 'itinerary',
  severity,
  message,
  ...(itemId != null ? { itemId } : {}),
  ...(relatedItemIds?.length ? { relatedItemIds } : {}),
})

const pushUniqueIssue = (issues: TripValidationIssue[], issue: TripValidationIssue) => {
  const key = [
    issue.code,
    issue.severity,
    issue.message,
    issue.itemId || '',
    (issue.relatedItemIds || []).join(','),
  ].join('|')

  if (
    issues.some(
      (entry) =>
        [
          entry.code,
          entry.severity,
          entry.message,
          entry.itemId || '',
          (entry.relatedItemIds || []).join(','),
        ].join('|') === key,
    )
  ) {
    return
  }

  issues.push(issue)
}

export const validateTripItineraryCoherence = (
  input: TripItineraryValidationInput,
): TripItineraryValidationResult => {
  const issues: TripValidationIssue[] = []
  const itemsByPosition = [...input.items].sort((a, b) => a.position - b.position || a.id - b.id)

  for (const item of itemsByPosition) {
    const coarseStart = getFlightDay(item)
    const coarseEnd = getFlightDay(item)

    if (hasInvalidDateRange(item)) {
      pushUniqueIssue(
        issues,
        makeIssue(
          'item_date_range_invalid',
          'blocking',
          `${item.title} has an invalid date range.`,
          item.id,
        ),
      )
    }

    if (!coarseStart) {
      pushUniqueIssue(
        issues,
        makeIssue(
          'item_dates_incomplete',
          'warning',
          `${item.title} is missing its live flight date, so itinerary sequencing is incomplete.`,
          item.id,
        ),
      )
    }

    if (input.tripStartDate && coarseStart && coarseStart < input.tripStartDate) {
      pushUniqueIssue(
        issues,
        makeIssue(
          'item_before_trip_start',
          'blocking',
          `${item.title} starts before the trip date range.`,
          item.id,
        ),
      )
    }

    if (input.tripEndDate && coarseEnd && coarseEnd > input.tripEndDate) {
      pushUniqueIssue(
        issues,
        makeIssue(
          'item_after_trip_end',
          'blocking',
          `${item.title} ends after the trip date range.`,
          item.id,
        ),
      )
    }
  }

  return { issues }
}
