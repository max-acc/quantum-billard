import { describe, expect, it } from 'vitest'
import { WELL_SOFTENING, softenedPull, wellAcceleration, wellPotential } from './gravity.js'

describe('softenedPull', () => {
  it('points at the source and scales with the strength', () => {
    const a = softenedPull(50, 0, 1000, 24)
    expect(a.x).toBeGreaterThan(0)
    expect(a.y).toBe(0)
    expect(softenedPull(50, 0, 2000, 24).x).toBeCloseTo(a.x * 2, 12)
  })

  it('vanishes at the centre instead of blowing up', () => {
    expect(softenedPull(0, 0, 1000, 24)).toEqual({ x: 0, y: 0 })
    expect(Number.isFinite(softenedPull(1e-9, 0, 1000, 24).x)).toBe(true)
  })

  it('falls off like 1/r^2 far away', () => {
    const near = Math.hypot(...Object.values(softenedPull(200, 0, 1000, 24)))
    const far = Math.hypot(...Object.values(softenedPull(400, 0, 1000, 24)))
    expect(near / far).toBeCloseTo(4, 0) // softening makes it 3.94
  })

  it('is the gradient of the potential', () => {
    const r = 80
    const h = 1e-4
    const force = (wellPotential(r + h, 1000) - wellPotential(r - h, 1000)) / (2 * h)
    expect(softenedPull(r, 0, 1000, WELL_SOFTENING).x).toBeCloseTo(force, 6)
  })
})

describe('wellAcceleration', () => {
  const attractor = { x: 100, y: 100, sign: 1 }
  const repeller = { x: 100, y: 100, sign: -1 }

  it('attracts towards an attractor and pushes away from a repeller', () => {
    expect(wellAcceleration([attractor], 0, 100, 1000).x).toBeGreaterThan(0)
    expect(wellAcceleration([repeller], 0, 100, 1000).x).toBeLessThan(0)
  })

  it('cancels an attractor and a repeller in the same place', () => {
    const a = wellAcceleration([attractor, repeller], 30, 70, 1000)
    expect(a.x).toBeCloseTo(0, 12)
    expect(a.y).toBeCloseTo(0, 12)
  })

  it('adds the pull of several wells and is zero without any', () => {
    const second = { x: 300, y: 100, sign: 1 }
    const both = wellAcceleration([attractor, second], 200, 100, 1000)
    expect(both.x).toBeCloseTo(0, 12) // equal pulls from both sides
    expect(wellAcceleration([], 5, 5, 1000)).toEqual({ x: 0, y: 0 })
  })
})
