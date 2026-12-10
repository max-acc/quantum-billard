import { describe, expect, it } from 'vitest'
import {
  MAX_RELATIVE_SPEED_UNCERTAINTY,
  packetSpread,
  relativeSpeedUncertainty,
  tunnelingProbability,
} from './quantum.js'

describe('tunnelingProbability', () => {
  it('is always a probability', () => {
    for (const energy of [0, 1, 10, 100, 1000]) {
      const p = tunnelingProbability(energy, 200, 20, 300)
      expect(p).toBeGreaterThanOrEqual(0)
      expect(p).toBeLessThanOrEqual(1)
    }
  })

  it('grows with the energy and is 1 above the barrier', () => {
    const low = tunnelingProbability(10, 200, 20, 300)
    const high = tunnelingProbability(150, 200, 20, 300)
    expect(high).toBeGreaterThan(low)
    expect(tunnelingProbability(200, 200, 20, 300)).toBe(1)
    expect(tunnelingProbability(500, 200, 20, 300)).toBe(1)
  })

  it('shrinks exponentially with the barrier width', () => {
    const thin = tunnelingProbability(50, 200, 10, 300)
    const thick = tunnelingProbability(50, 200, 20, 300)
    expect(thick).toBeLessThan(thin)
    expect(thick).toBeCloseTo(thin ** 2, 10) // exp(-2 k w) is multiplicative in w
  })

  it('grows with hbar and vanishes for a classical (hbar -> 0) world', () => {
    expect(tunnelingProbability(50, 200, 20, 600)).toBeGreaterThan(
      tunnelingProbability(50, 200, 20, 300),
    )
    expect(tunnelingProbability(50, 200, 20, 0)).toBe(0)
  })

  it('matches the formula', () => {
    const kappa = Math.sqrt(2 * (200 - 50)) / 300
    expect(tunnelingProbability(50, 200, 20, 300)).toBeCloseTo(Math.exp(-2 * kappa * 20), 12)
  })

  it('lets everything through a barrier of no thickness', () => {
    expect(tunnelingProbability(0, 200, 0, 300)).toBe(1)
  })
})

describe('packetSpread', () => {
  it('starts at sigma0, grows monotonically and respects the limit', () => {
    expect(packetSpread(0, 1.5, 15, 25)).toBe(1.5)
    let last = 0
    for (let t = 0; t < 500; t += 10) {
      const s = packetSpread(t, 1.5, 15, 25)
      expect(s).toBeGreaterThanOrEqual(last)
      last = s
    }
    expect(packetSpread(1e6, 1.5, 15, 25)).toBe(25)
  })

  it('follows sigma0 * sqrt(1 + (t/tau)^2)', () => {
    expect(packetSpread(30, 2, 15, 100)).toBeCloseTo(2 * Math.sqrt(5), 10)
  })
})

describe('relativeSpeedUncertainty', () => {
  it('is larger for a sharper direction (the uncertainty trade-off)', () => {
    const sharp = relativeSpeedUncertainty(0.3, 0.1)
    const blurry = relativeSpeedUncertainty(1.2, 0.1)
    expect(sharp).toBeGreaterThan(blurry)
    expect(sharp * 0.3).toBeCloseTo(0.1, 10)
    expect(blurry * 1.2).toBeCloseTo(0.1, 10)
  })

  it('is capped, and zero without the effect', () => {
    expect(relativeSpeedUncertainty(0.001, 0.1)).toBe(MAX_RELATIVE_SPEED_UNCERTAINTY)
    expect(relativeSpeedUncertainty(0, 0.1)).toBe(MAX_RELATIVE_SPEED_UNCERTAINTY)
    expect(relativeSpeedUncertainty(0.5, 0)).toBe(0)
  })
})
