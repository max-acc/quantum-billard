// Softened gravity: a = G * d / (|d|^2 + eps^2)^(3/2). It points at the source, is largest a
// little way out and goes to zero at the centre, so nothing blows up when a ball reaches it.

export const WELL_SOFTENING = 24 // table units
export const MAX_WELLS = 6

/** Acceleration towards an offset `(dx, dy)` from the source. */
export function softenedPull(dx, dy, strength, softening) {
  const d2 = dx * dx + dy * dy + softening * softening
  const factor = strength / (d2 * Math.sqrt(d2))
  return { x: dx * factor, y: dy * factor }
}

/** Total acceleration at (x, y) from all wells; `sign` +1 attracts, -1 repels. */
export function wellAcceleration(wells, x, y, strength, softening = WELL_SOFTENING) {
  let ax = 0
  let ay = 0
  for (const well of wells) {
    const pull = softenedPull(well.x - x, well.y - y, strength * well.sign, softening)
    ax += pull.x
    ay += pull.y
  }
  return { x: ax, y: ay }
}

/** Potential energy per unit mass of a single attractor of the given strength. */
export function wellPotential(distance, strength, softening = WELL_SOFTENING) {
  return -strength / Math.sqrt(distance * distance + softening * softening)
}
