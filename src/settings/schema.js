/**
 * Declarative description of every user-changeable setting. The settings panel is built
 * from this list, so a new setting only needs one entry here (and a reader in the game).
 *
 * Item fields:
 *   key       name of the value in the live config
 *   label     text in the panel
 *   type      'range' | 'toggle'
 *   default   initial value
 *   min, max, step   for 'range'
 *   format    optional (value) => string for the number shown next to a range
 *   hint      optional one-line explanation
 *   dependsOn optional key of a toggle; the control is disabled while that toggle is off
 */
const percent = (digits) => (value) => `${(value * 100).toFixed(digits)} %`

export const SETTINGS_SCHEMA = [
  {
    id: 'physics',
    label: 'Physics',
    items: [
      {
        key: 'friction',
        label: 'Friction',
        type: 'range',
        min: 0,
        max: 0.05,
        step: 0.0005,
        default: 0.005,
        format: percent(2),
        hint: 'Share of its speed a ball loses every step.',
      },
      {
        key: 'restitution',
        label: 'Ball bounciness',
        type: 'range',
        min: 0,
        max: 1,
        step: 0.01,
        default: 1,
        hint: '1 = perfectly elastic collisions between balls.',
      },
      {
        key: 'wallRestitution',
        label: 'Cushion bounciness',
        type: 'range',
        min: 0,
        max: 1,
        step: 0.01,
        default: 1,
      },
      {
        key: 'maxVelocity',
        label: 'Maximum shot speed',
        type: 'range',
        min: 5,
        max: 40,
        step: 0.5,
        default: 21,
      },
      {
        key: 'shotScale',
        label: 'Pull distance per speed',
        type: 'range',
        min: 4,
        max: 20,
        step: 0.5,
        default: 10,
        hint: 'Higher values need a longer pull for the same power.',
      },
    ],
  },
  {
    id: 'quantum',
    label: 'Quantum',
    items: [
      {
        key: 'deviationScale',
        label: 'Randomness',
        type: 'range',
        min: 0,
        max: 3,
        step: 0.05,
        default: 1,
        hint: 'Width of the random angle of shots and collisions. 0 = classic billiards.',
      },
      {
        key: 'showAimSpread',
        label: 'Show the spread of a shot',
        type: 'toggle',
        default: false,
        hint: 'Draws the cone of directions the shot may take (1 and 2 sigma).',
      },
    ],
  },
  {
    id: 'table',
    label: 'Table',
    items: [
      {
        key: 'ballRadius',
        label: 'Ball size',
        type: 'range',
        min: 6,
        max: 16,
        step: 0.5,
        default: 10,
      },
      {
        key: 'pocketRadius',
        label: 'Pocket size',
        type: 'range',
        min: 8,
        max: 30,
        step: 0.5,
        default: 15,
      },
    ],
  },
  {
    id: 'display',
    label: 'Display',
    items: [{ key: 'showAimLine', label: 'Show the aim line', type: 'toggle', default: true }],
  },
]

/** Flat { key: default } map of a schema. */
export function schemaDefaults(schema = SETTINGS_SCHEMA) {
  const defaults = {}
  for (const group of schema) {
    for (const item of group.items) {
      if (item.key) defaults[item.key] = item.default
    }
  }
  return defaults
}
