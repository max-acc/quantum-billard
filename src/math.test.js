import { describe, expect, it } from 'vitest'
import { deviationDensity, erf, rotate, sampleDeviation } from './math.js'
import { seeded } from './testUtils.js'

describe('erf', () => {
  it('matches known values', () => {
    expect(erf(0)).toBeCloseTo(0, 6)
    expect(erf(1)).toBeCloseTo(0.8427008, 6)
    expect(erf(-1)).toBeCloseTo(-0.8427008, 6)
    expect(erf(3)).toBeCloseTo(0.9999779, 6)
  })
})

describe('deviationDensity', () => {
  it.each([0.05, 0.3, 0.8, Math.PI / 2])('integrates to 1 for sigma %f', (sigma) => {
    const n = 200000
    const h = (2 * Math.PI) / n
    let sum = 0
    for (let i = 0; i < n; i++) sum += deviationDensity(-Math.PI + (i + 0.5) * h, sigma) * h
    expect(sum).toBeCloseTo(1, 5)
  })
})

describe('sampleDeviation', () => {
  it('returns no deviation for sigma 0', () => {
    expect(sampleDeviation(0)).toBe(0)
  })

  it('stays inside [-pi, pi]', () => {
    const rng = seeded(1)
    for (let i = 0; i < 5000; i++) {
      expect(Math.abs(sampleDeviation(Math.PI / 2, rng))).toBeLessThanOrEqual(Math.PI)
    }
  })

  it('follows the density: symmetric with the expected spread', () => {
    const rng = seeded(2)
    const sigma = 0.2
    const samples = Array.from({ length: 40000 }, () => sampleDeviation(sigma, rng))
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length
    const std = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length)
    expect(mean).toBeCloseTo(0, 1)
    expect(std).toBeCloseTo(sigma, 1)
  })

  it('also covers very narrow distributions (no cap on the density)', () => {
    const rng = seeded(3)
    const samples = Array.from({ length: 5000 }, () => sampleDeviation(0.005, rng))
    const near = samples.filter((x) => Math.abs(x) < 0.02).length
    expect(near / samples.length).toBeGreaterThan(0.99)
  })
})

describe('rotate', () => {
  it('rotates a vector counter-clockwise', () => {
    const r = rotate(1, 0, Math.PI / 2)
    expect(r.x).toBeCloseTo(0)
    expect(r.y).toBeCloseTo(1)
  })
})

describe('sampleDeviation with a degenerate random source', () => {
  it('terminates and stays inside [-pi, pi]', () => {
    const angle = sampleDeviation(Math.PI / 2, () => 0.999999)
    expect(Math.abs(angle)).toBeLessThanOrEqual(Math.PI)
  })
})
