import type { SavedItem, SavedVertical } from '~/types/save-compare/saved-item'

export const MIN_COMPARE_ITEMS = 2
export const MAX_COMPARE_ITEMS = 4
export const COMPARE_MISMATCH_LOG_PREFIX = '[decision-compare-mismatch]'

export const canOpenCompare = (savedCount: number) => savedCount >= MIN_COMPARE_ITEMS

export const verticalCompareLabel = (vertical: SavedVertical, count: number) => {
  return `${count} ${count === 1 ? 'flight' : 'flights'} saved`
}

const COMPARE_TITLES: Record<SavedVertical, string> = {
  flights: 'Compare flights',
}

export const verticalCompareTitle = (vertical: SavedVertical) => COMPARE_TITLES[vertical]

export const toggleComparedItem = (items: SavedItem[], item: SavedItem) => {
  const exists = items.some((entry) => entry.id === item.id)
  if (exists) {
    return {
      items: items.filter((entry) => entry.id !== item.id),
      changed: true,
      removed: true,
      maxed: false,
    }
  }

  if (items.length >= MAX_COMPARE_ITEMS) {
    return {
      items,
      changed: false,
      removed: false,
      maxed: true,
    }
  }

  return {
    items: [item, ...items.filter((entry) => entry.id !== item.id)],
    changed: true,
    removed: false,
    maxed: false,
  }
}

export const isItemCompared = (items: SavedItem[], id: string) => {
  return items.some((item) => item.id === id)
}

export const compareCountLabel = (vertical: SavedVertical, count: number) => {
  return `${count} ${count === 1 ? 'flight' : 'flights'} selected`
}

export const compareFieldDefinitions: Record<
  SavedVertical,
  Array<{ key: string; label: string }>
> = {
  flights: [
    { key: 'price', label: 'Price' },
    { key: 'airline', label: 'Airline' },
    { key: 'route', label: 'Route' },
    { key: 'schedule', label: 'Schedule' },
    { key: 'duration', label: 'Trip time' },
    { key: 'stops', label: 'Stops' },
    { key: 'cabin', label: 'Cabin' },
    { key: 'availability', label: 'Availability' },
  ],
}
