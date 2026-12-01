import assert from 'node:assert/strict'
import test from 'node:test'

const sourcesModule = await import('./inventorySources.ts')
const envModule = await import('~/lib/server/runtime-env.server')

const allSeed = { flight: 'seed' } as const
const liveFlights = { flight: 'duffel' } as const

test('seeded inventory is allowed outside production builds', () => {
  for (const nodeEnv of [undefined, 'development', 'test']) {
    assert.deepEqual(
      sourcesModule.findBlockedSeedVerticals({ nodeEnv, allowSeedInventory: undefined, sources: allSeed }),
      [],
    )
  }
})

test('production refuses seeded flights unless explicitly allowed', () => {
  assert.deepEqual(
    sourcesModule.findBlockedSeedVerticals({
      nodeEnv: 'production',
      allowSeedInventory: undefined,
      sources: allSeed,
    }),
    ['flight'],
  )
  assert.deepEqual(
    sourcesModule.findBlockedSeedVerticals({
      nodeEnv: 'production',
      allowSeedInventory: 'false',
      sources: allSeed,
    }),
    ['flight'],
  )
  assert.deepEqual(
    sourcesModule.findBlockedSeedVerticals({
      nodeEnv: 'production',
      allowSeedInventory: 'true',
      sources: allSeed,
    }),
    [],
  )
})

test('production serves normally once a supplier serves flights', () => {
  for (const allowSeedInventory of [undefined, 'false', 'true']) {
    assert.deepEqual(
      sourcesModule.findBlockedSeedVerticals({
        nodeEnv: 'production',
        allowSeedInventory,
        sources: liveFlights,
      }),
      [],
    )
  }
})

test('inventory sources follow the configured flight provider', () => {
  const env = (values: Record<string, string>) => ({ get: (key: string) => values[key] })
  try {
    envModule.initializeServerRuntimeEnv(env({}))
    assert.deepEqual(sourcesModule.getInventorySources(), allSeed)

    envModule.initializeServerRuntimeEnv(
      env({ ANDACITY_FLIGHT_PROVIDER: 'duffel', DUFFEL_ACCESS_TOKEN: 'duffel_test_abc' }),
    )
    assert.deepEqual(sourcesModule.getInventorySources(), liveFlights)
  } finally {
    envModule.initializeServerRuntimeEnv(env({}))
  }
})
