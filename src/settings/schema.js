/**
 * Declarative description of every user-changeable setting. The settings panel is built
 * from this list, so a new setting only needs one entry here (and a reader in the game).
 *
 * Item fields:
 *   key       name of the value in the live config (not for 'action' items, which have an `id`)
 *   label     text in the panel
 *   type      'range' | 'toggle' | 'action' (a button; its handler is given to the panel by id)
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
        key: 'tunneling',
        label: 'Quantum tunneling',
        type: 'toggle',
        default: false,
        hint: 'A ball may pass through another ball or the cushion (and reappear on the other side) instead of bouncing.',
      },
      {
        key: 'tunnelingStrength',
        label: 'Tunneling strength',
        type: 'range',
        min: 0.2,
        max: 3,
        step: 0.05,
        default: 1,
        dependsOn: 'tunneling',
        hint: 'Larger = more tunneling. Faster balls tunnel more often.',
      },
      {
        key: 'waveCloud',
        label: 'Wave-packet cloud',
        type: 'toggle',
        default: false,
        hint: 'Moving balls blur into a probability cloud that collapses when they hit something.',
      },
      {
        key: 'cloudSpread',
        label: 'Cloud spreading',
        type: 'range',
        min: 0.2,
        max: 3,
        step: 0.05,
        default: 1,
        dependsOn: 'waveCloud',
      },
      {
        key: 'heisenberg',
        label: 'Heisenberg mode',
        type: 'toggle',
        default: false,
        hint: 'A sharp direction costs a sharp speed: gentle shots get an uncertain power.',
      },
      {
        key: 'heisenbergConstant',
        label: 'Uncertainty constant',
        type: 'range',
        min: 0.02,
        max: 0.4,
        step: 0.01,
        default: 0.12,
        dependsOn: 'heisenberg',
        hint: 'Product of direction uncertainty and relative speed uncertainty.',
      },
      {
        key: 'showImpactFan',
        label: 'Show impact deviations',
        type: 'toggle',
        default: false,
        hint: 'At every hit: the classic direction (dashed), the actual one and the spread drawn from.',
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
    id: 'gravity',
    label: 'Gravity',
    items: [
      {
        key: 'gravity',
        label: 'Gravity wells',
        type: 'toggle',
        default: false,
        hint: 'Wells on the table pull (or push) the balls and bend their paths. Right-click a well to remove it.',
      },
      {
        key: 'gravityStrength',
        label: 'Well strength',
        type: 'range',
        min: 100,
        max: 3000,
        step: 50,
        default: 800,
        dependsOn: 'gravity',
      },
      { id: 'addAttractor', type: 'action', label: 'Place an attractor', dependsOn: 'gravity' },
      { id: 'addRepeller', type: 'action', label: 'Place a repeller', dependsOn: 'gravity' },
      { id: 'clearWells', type: 'action', label: 'Remove all wells', dependsOn: 'gravity' },
      {
        key: 'ballGravity',
        label: 'Balls attract each other',
        type: 'toggle',
        default: false,
        hint: 'Every ball pulls on the others, bending their paths after a near miss.',
      },
      {
        key: 'ballGravityStrength',
        label: 'Ball attraction',
        type: 'range',
        min: 20,
        max: 1000,
        step: 10,
        default: 200,
        dependsOn: 'ballGravity',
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
