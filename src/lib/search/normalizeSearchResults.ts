import type { SearchParams } from '~/types/search'
import type { SearchEntity, SearchVertical } from '~/types/search-entity'
import { normalizeFlightSearch } from './normalizeFlightSearch.ts'

export type NormalizeSearchResultsOptions = {
  providerName?: string
  snapshotTimestamp?: string | null
}

const normalizeContext = (vertical: SearchVertical, context: SearchParams): SearchParams =>
  context.vertical === vertical
    ? context
    : {
        ...context,
        vertical,
      }

const dedupeNormalizedResults = <TEntity extends SearchEntity>(
  results: readonly TEntity[],
): TEntity[] => {
  const seenInventoryIds = new Set<string>()
  const dedupedResults: TEntity[] = []

  for (const result of results) {
    if (seenInventoryIds.has(result.inventoryId)) continue
    seenInventoryIds.add(result.inventoryId)
    dedupedResults.push(result)
  }

  return dedupedResults
}

export function normalizeSearchResults(
  vertical: SearchVertical,
  providerResults: readonly unknown[],
  context: SearchParams,
  options: NormalizeSearchResultsOptions = {},
): ReturnType<typeof normalizeFlightSearch> {
  const normalizedContext = normalizeContext(vertical, context)

  return dedupeNormalizedResults(
    normalizeFlightSearch(providerResults, normalizedContext, options),
  )
}
