import { parseInventoryId } from '~/lib/inventory/inventory-id'

export type ResolvedFlightInventory = {
  vertical: 'flight'
  inventoryId: string
  providerQuery: {
    airlineCode: string
    flightNumber: string
    departDate: string
    originCode: string
    destinationCode: string
  }
}

export type ResolvedInventory = ResolvedFlightInventory

export const resolveInventory = (inventoryId: string): ResolvedInventory | null => {
  const parsed = parseInventoryId(inventoryId)
  if (!parsed) return null

  return {
    vertical: parsed.vertical,
    inventoryId: parsed.raw,
    providerQuery: {
      airlineCode: parsed.carrier,
      flightNumber: parsed.flightNumber,
      departDate: parsed.departDate,
      originCode: parsed.origin,
      destinationCode: parsed.destination,
    },
  }
}
