import { schemaDefaults } from './settings/schema.js'

/** Values that are not user settings. */
export const STATIC_CONFIG = Object.freeze({
  table: { width: 800, height: 400, color: '#155843' },
  stopThreshold: 0.1, // speed below which a ball counts as stopped
  whiteStart: { x: 100 },
})

/** Static values plus the default of every setting; the live config is a copy of this. */
export const DEFAULTS = Object.freeze({ ...STATIC_CONFIG, ...schemaDefaults() })

export const BALL_SETUP = Object.freeze([
  { x: 100, y: 200, color: 'white' },
  { x: 150, y: 220, color: 'black' },
  { x: 160, y: 240, color: 'green' },
  { x: 190, y: 290, color: 'orange' },
  { x: 200, y: 320, color: 'lime' },
  { x: 250, y: 200, color: 'red' },
  { x: 300, y: 150, color: 'blue' },
  { x: 500, y: 250, color: 'yellow' },
])
