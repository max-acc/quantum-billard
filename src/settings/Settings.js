import { DEFAULTS } from '../config.js'
import { SETTINGS_SCHEMA } from './schema.js'

const STORAGE_KEY = 'quantum-billard:settings:v1'

/**
 * Holds the live config. `values` is mutated in place, so the game and the physics keep
 * reading the current numbers without being notified; listeners are for things that need
 * to react (repaint, update the panel). Changes are saved to localStorage.
 */
export class Settings {
  constructor(schema = SETTINGS_SCHEMA, storage = defaultStorage(), base = DEFAULTS) {
    this.schema = schema
    this.storage = storage
    this.base = base
    this.items = new Map(
      schema
        .flatMap((group) => group.items)
        .filter((item) => item.key) // buttons have no value
        .map((item) => [item.key, item]),
    )
    this.values = { ...base }
    this.listeners = new Set()
    this.#load()
  }

  get(key) {
    return this.values[key]
  }

  set(key, value) {
    const item = this.items.get(key)
    if (!item) return
    const next = coerce(item, value)
    if (next === undefined || next === this.values[key]) return
    this.values[key] = next
    this.#changed()
  }

  reset() {
    for (const item of this.items.values()) this.values[item.key] = item.default
    this.#changed()
  }

  isDefault() {
    return [...this.items.values()].every((item) => this.values[item.key] === item.default)
  }

  /** @returns {() => void} unsubscribe function */
  subscribe(listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  #changed() {
    this.#save()
    for (const listener of this.listeners) listener(this)
  }

  #load() {
    let saved
    try {
      saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? 'null')
    } catch {
      return // unreadable or storage blocked: keep the defaults
    }
    if (!saved || typeof saved !== 'object') return

    for (const item of this.items.values()) {
      const value = coerce(item, saved[item.key])
      if (value !== undefined) this.values[item.key] = value
    }
  }

  #save() {
    const saved = {}
    for (const item of this.items.values()) {
      if (this.values[item.key] !== item.default) saved[item.key] = this.values[item.key]
    }
    try {
      if (Object.keys(saved).length === 0) this.storage?.removeItem(STORAGE_KEY)
      else this.storage?.setItem(STORAGE_KEY, JSON.stringify(saved))
    } catch {
      // storage full or blocked: the setting still applies for this session
    }
  }
}

/** Returns a valid value for the item, or undefined if `value` is not usable. */
function coerce(item, value) {
  if (item.type === 'toggle') return typeof value === 'boolean' ? value : undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.min(item.max, Math.max(item.min, value))
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null // access can throw when site data is blocked
  }
}
