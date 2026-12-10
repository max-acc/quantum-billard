// Quantum-inspired formulas behind the optional effects. Pure functions, so they are easy to test.

/**
 * Probability that a particle of kinetic `energy` tunnels through a rectangular barrier of
 * height `barrierEnergy` and thickness `width` (mass 1): T ~ exp(-2 * kappa * width) with
 * kappa = sqrt(2 * (V - E)) / hbar. Above the barrier it always gets through.
 */
export function tunnelingProbability(energy, barrierEnergy, width, hbar) {
  if (energy >= barrierEnergy) return 1
  if (!(hbar > 0)) return 0
  const kappa = Math.sqrt(2 * (barrierEnergy - energy)) / hbar
  return Math.exp(-2 * kappa * Math.max(0, width))
}

/**
 * Standard deviation of a free wave packet after `time` steps (it spreads like
 * sigma0 * sqrt(1 + (t / tau)^2)), limited to `limit`. `time` 0 is a sharp ball.
 */
export function packetSpread(time, sigma0, tau, limit) {
  return Math.min(limit, sigma0 * Math.sqrt(1 + (time / tau) ** 2))
}

/**
 * Relative speed uncertainty for a shot whose direction is uncertain by `angleSigma`:
 * angle and speed cannot both be sharp, sigma_angle * (sigma_speed / speed) >= constant.
 * Capped so a shot never becomes pure noise.
 */
export const MAX_RELATIVE_SPEED_UNCERTAINTY = 0.6
export function relativeSpeedUncertainty(angleSigma, constant) {
  if (!(constant > 0)) return 0
  if (!(angleSigma > 0)) return MAX_RELATIVE_SPEED_UNCERTAINTY
  return Math.min(constant / angleSigma, MAX_RELATIVE_SPEED_UNCERTAINTY)
}
