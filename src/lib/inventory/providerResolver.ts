import type { ParsedInventoryId } from '~/lib/inventory/inventory-id'
import { resolveFlightInventory } from '~/lib/inventory/resolvers/resolveFlightInventory'
import { getProvider } from '~/lib/providers/providerRegistry'
import type {
  InventoryProviderResolvers,
  ResolveInventoryRecordInput,
  ResolvedInventoryRecord,
} from '~/types/inventory'

export const DEFAULT_INVENTORY_PROVIDER_RESOLVERS: InventoryProviderResolvers = {
  flight: resolveFlightInventory,
}

const normalizeProviderName = (value: string | null | undefined) =>
  String(value || '').trim().toLowerCase()

const resolveWithResolverOverride = async (
  input: ResolveInventoryRecordInput & {
    parsedInventory: ParsedInventoryId
    checkedAt: string
    resolvers?: Partial<InventoryProviderResolvers>
  },
): Promise<{
  matched: boolean
  result: ResolvedInventoryRecord | null
}> => {
  try {
    if (input.resolvers?.flight) {
      return {
        matched: true,
        result: await input.resolvers.flight({
          inventoryId: input.inventoryId,
          parsedInventory: input.parsedInventory,
          providerInventoryId: input.providerInventoryId,
          checkedAt: input.checkedAt,
        }),
      }
    }

    return {
      matched: false,
      result: null,
    }
  } catch {
    return {
      matched: true,
      result: null,
    }
  }
}

const resolveWithRegisteredProvider = async (
  input: ResolveInventoryRecordInput & {
    parsedInventory: ParsedInventoryId
    checkedAt: string
  },
): Promise<{
  matched: boolean
  result: ResolvedInventoryRecord | null
}> => {
  const requestedProvider = normalizeProviderName(input.provider)
  // Saved items often carry a display label (e.g. the airline) rather than a
  // registered provider key; fall back to the vertical's active provider so
  // they revalidate against the configured inventory source.
  const provider =
    (requestedProvider ? getProvider(requestedProvider) : null) ||
    getProvider(input.parsedInventory.vertical)

  if (!provider) {
    return {
      matched: false,
      result: null,
    }
  }

  try {
    if (provider.resolveInventoryRecord) {
      return {
        matched: true,
        result: await provider.resolveInventoryRecord({
          inventoryId: input.inventoryId,
          providerInventoryId: input.providerInventoryId,
          checkedAt: input.checkedAt,
        }),
      }
    }

    const entity = await provider.resolveInventory(input.inventoryId)
    return {
      matched: true,
      result: entity
        ? {
            entity,
            checkedAt: input.checkedAt,
            isAvailable: null,
          }
        : null,
    }
  } catch {
    return {
      matched: true,
      result: null,
    }
  }
}

export const resolveInventoryViaProvider = async (
  input: ResolveInventoryRecordInput & {
    parsedInventory: ParsedInventoryId
    checkedAt: string
    resolvers?: Partial<InventoryProviderResolvers>
  },
): Promise<ResolvedInventoryRecord | null> => {
  const override = await resolveWithResolverOverride(input)
  if (override.matched) {
    return override.result
  }

  const registeredProvider = await resolveWithRegisteredProvider(input)
  if (registeredProvider.matched) {
    return registeredProvider.result
  }

  const resolvers: InventoryProviderResolvers = {
    ...DEFAULT_INVENTORY_PROVIDER_RESOLVERS,
    ...input.resolvers,
  }

  try {
    return await resolvers.flight({
      inventoryId: input.inventoryId,
      parsedInventory: input.parsedInventory,
      providerInventoryId: input.providerInventoryId,
      checkedAt: input.checkedAt,
    })
  } catch {
    return null
  }
}
