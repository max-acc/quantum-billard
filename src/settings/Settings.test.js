import { describe, expect, it, vi } from 'vitest'
import { DEFAULTS } from '../config.js'
import { Settings } from './Settings.js'
import { SETTINGS_SCHEMA, schemaDefaults } from './schema.js'

const memoryStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
    data,
  }
}
const KEY = 'quantum-billard:settings:v1'

describe('schema', () => {
  it('has unique keys with a valid default for every item', () => {
    const all = SETTINGS_SCHEMA.flatMap((group) => group.items)
    const items = all.filter((item) => item.type !== 'action')
    const keys = items.map((item) => item.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const item of items) {
      if (item.type === 'range') {
        expect(item.default).toBeGreaterThanOrEqual(item.min)
        expect(item.default).toBeLessThanOrEqual(item.max)
        expect(item.step).toBeGreaterThan(0)
      } else {
        expect(typeof item.default).toBe('boolean')
      }
      if (item.dependsOn) expect(keys).toContain(item.dependsOn)
    }
    for (const action of all.filter((item) => item.type === 'action')) {
      expect(action.id).toBeTruthy()
      expect(action.key).toBeUndefined()
      if (action.dependsOn) expect(keys).toContain(action.dependsOn)
    }
  })

  it('makes every default part of the config', () => {
    for (const [key, value] of Object.entries(schemaDefaults())) expect(DEFAULTS[key]).toBe(value)
  })
})

describe('Settings', () => {
  it('starts from the defaults', () => {
    const settings = new Settings(SETTINGS_SCHEMA, memoryStorage())
    expect(settings.values).toEqual(DEFAULTS)
    expect(settings.isDefault()).toBe(true)
  })

  it('changes the live values in place and notifies listeners', () => {
    const settings = new Settings(SETTINGS_SCHEMA, memoryStorage())
    const live = settings.values
    const listener = vi.fn()
    settings.subscribe(listener)

    settings.set('friction', 0.02)

    expect(live.friction).toBe(0.02)
    expect(settings.values).toBe(live)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('does not notify when nothing changes', () => {
    const settings = new Settings(SETTINGS_SCHEMA, memoryStorage())
    const listener = vi.fn()
    settings.subscribe(listener)
    settings.set('friction', DEFAULTS.friction)
    expect(listener).not.toHaveBeenCalled()
  })

  it('clamps numbers into the allowed range and rejects wrong types', () => {
    const settings = new Settings(SETTINGS_SCHEMA, memoryStorage())
    settings.set('friction', 5)
    expect(settings.get('friction')).toBe(0.05)
    settings.set('friction', -1)
    expect(settings.get('friction')).toBe(0)
    settings.set('friction', 'fast')
    settings.set('friction', NaN)
    expect(settings.get('friction')).toBe(0)
    settings.set('showAimLine', 'yes')
    expect(settings.get('showAimLine')).toBe(true)
    settings.set('unknownKey', 1)
    expect(settings.values.unknownKey).toBeUndefined()
  })

  it('unsubscribes', () => {
    const settings = new Settings(SETTINGS_SCHEMA, memoryStorage())
    const listener = vi.fn()
    settings.subscribe(listener)()
    settings.set('friction', 0.02)
    expect(listener).not.toHaveBeenCalled()
  })

  it('resets everything to the defaults', () => {
    const settings = new Settings(SETTINGS_SCHEMA, memoryStorage())
    settings.set('friction', 0.03)
    settings.set('showAimSpread', true)
    settings.reset()
    expect(settings.values).toEqual(DEFAULTS)
    expect(settings.isDefault()).toBe(true)
  })
})

describe('persistence', () => {
  it('saves only the changed values and restores them', () => {
    const storage = memoryStorage()
    const first = new Settings(SETTINGS_SCHEMA, storage)
    first.set('friction', 0.02)
    first.set('showAimLine', false)

    expect(JSON.parse(storage.data.get(KEY))).toEqual({ friction: 0.02, showAimLine: false })

    const second = new Settings(SETTINGS_SCHEMA, storage)
    expect(second.get('friction')).toBe(0.02)
    expect(second.get('showAimLine')).toBe(false)
    expect(second.get('restitution')).toBe(DEFAULTS.restitution)
  })

  it('removes the stored entry again after a reset', () => {
    const storage = memoryStorage()
    const settings = new Settings(SETTINGS_SCHEMA, storage)
    settings.set('friction', 0.02)
    settings.reset()
    expect(storage.data.has(KEY)).toBe(false)
  })

  it('ignores corrupt, foreign or out-of-range stored data', () => {
    const corrupt = new Settings(SETTINGS_SCHEMA, memoryStorage({ [KEY]: '{nope' }))
    expect(corrupt.values).toEqual(DEFAULTS)

    const foreign = new Settings(
      SETTINGS_SCHEMA,
      memoryStorage({ [KEY]: JSON.stringify({ friction: 'x', evil: 1, showAimLine: 3 }) }),
    )
    expect(foreign.values).toEqual(DEFAULTS)

    const outOfRange = new Settings(
      SETTINGS_SCHEMA,
      memoryStorage({ [KEY]: JSON.stringify({ friction: 99 }) }),
    )
    expect(outOfRange.get('friction')).toBe(0.05)
  })

  it('works when storage is missing or throws', () => {
    const none = new Settings(SETTINGS_SCHEMA, null)
    none.set('friction', 0.02)
    expect(none.get('friction')).toBe(0.02)

    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    const settings = new Settings(SETTINGS_SCHEMA, broken)
    expect(() => settings.set('friction', 0.02)).not.toThrow()
    expect(settings.get('friction')).toBe(0.02)
  })
})
