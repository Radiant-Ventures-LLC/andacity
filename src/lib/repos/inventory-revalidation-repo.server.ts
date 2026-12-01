import { inArray } from 'drizzle-orm'
import { getDb } from '~/lib/db/client.server'
import { flightFares, flightItineraries } from '~/lib/db/schema'

export type InventoryRevalidationItemType = 'flight'

export type InventoryRevalidationResult = {
  itemType: InventoryRevalidationItemType
  checkedAt: string
  revalidatedCount: number
  missingIds: number[]
}

const normalizeInventoryIds = (ids: number[]) =>
  Array.from(
    new Set(
      ids
        .map((value) => Number.parseInt(String(value), 10))
        .filter((value) => Number.isFinite(value) && value > 0),
    ),
  )

export async function revalidateInventoryFreshness(input: {
  itemType: InventoryRevalidationItemType
  inventoryIds: number[]
}): Promise<InventoryRevalidationResult> {
  const inventoryIds = normalizeInventoryIds(input.inventoryIds)
  if (!inventoryIds.length) {
    return {
      itemType: input.itemType,
      checkedAt: new Date().toISOString(),
      revalidatedCount: 0,
      missingIds: [],
    }
  }

  const checkedAtDate = new Date()
  const checkedAt = checkedAtDate.toISOString()
  const db = getDb()

  const updatedItineraries = await db
    .update(flightItineraries)
    .set({
      updatedAt: checkedAtDate,
    })
    .where(inArray(flightItineraries.id, inventoryIds))
    .returning({
      inventoryId: flightItineraries.id,
    })

  const foundIds = Array.from(
    new Set(updatedItineraries.map((row) => row.inventoryId)),
  )

  if (foundIds.length) {
    await db
      .update(flightFares)
      .set({
        updatedAt: checkedAtDate,
      })
      .where(inArray(flightFares.itineraryId, foundIds))
  }

  const foundIdSet = new Set(foundIds)

  return {
    itemType: input.itemType,
    checkedAt,
    revalidatedCount: foundIdSet.size,
    missingIds: inventoryIds.filter((id) => !foundIdSet.has(id)),
  }
}
