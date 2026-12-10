// Numerical helpers for the quantum-style angular deviation of shots and collisions.

export function gaussian(x, sigma) {
  const coefficient = 1 / Math.sqrt(2 * Math.PI * sigma ** 2)
  return coefficient * Math.exp(-(x ** 2) / (2 * sigma ** 2))
}

/** Abramowitz-Stegun approximation of the error function. */
export function erf(x) {
  const a1 = 0.254829592
  const a2 = -0.284496736
  const a3 = 1.421413741
  const a4 = -1.453152027
  const a5 = 1.061405429
  const p = 0.3275911

  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)
  const t = 1 / (1 + p * ax)
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax)
  return sign * y
}

/** Probability mass of the Gaussian that lies inside [-pi, pi]. */
function massInside(sigma) {
  return erf(Math.PI / (Math.SQRT2 * sigma))
}

/**
 * Density of the angular deviation on [-pi, pi]: a Gaussian plus a uniform
 * offset carrying the mass the Gaussian has outside the interval, so the
 * density integrates to exactly 1.
 */
export function deviationDensity(x, sigma) {
  return gaussian(x, sigma) + (1 - massInside(sigma)) / (2 * Math.PI)
}

const MAX_SAMPLE_ATTEMPTS = 1000

/** Standard normal sample (Box-Muller). */
export function standardNormal(rng) {
  const u = 1 - rng() // (0, 1], avoids log(0)
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/**
 * Samples an angle (radians) exactly from `deviationDensity`: with the
 * probability of the uniform offset draw uniformly, otherwise draw from the
 * Gaussian restricted to [-pi, pi].
 */
export function sampleDeviation(sigma, rng = Math.random) {
  if (!(sigma > 0)) return 0

  if (rng() < 1 - massInside(sigma)) return (rng() * 2 - 1) * Math.PI
  // Rejection sampling; the limit only matters for a degenerate random source.
  let angle = 0
  for (let attempt = 0; attempt < MAX_SAMPLE_ATTEMPTS; attempt++) {
    angle = standardNormal(rng) * sigma
    if (Math.abs(angle) <= Math.PI) return angle
  }
  return Math.max(-Math.PI, Math.min(Math.PI, angle))
}

export function rotate(vx, vy, angle) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return { x: vx * cos - vy * sin, y: vx * sin + vy * cos }
}
