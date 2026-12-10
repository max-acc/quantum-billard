import { describe, expect, it } from 'vitest'
import { Ball } from './Ball.js'
import { DEFAULTS } from './config.js'
import { chooseCollisionAxis, Physics } from './Physics.js'
import { Table } from './Table.js'
import { seeded } from './testUtils.js'

const config = { ...DEFAULTS, friction: 0, stopThreshold: 0 }
const deterministic = { ...config, deviationScale: 0 }
const table = new Table(config.table, config)
const ball = (x, y, dx = 0, dy = 0, color = 'red') =>
  Object.assign(new Ball({ x, y, color }), { dx, dy })
const momentum = (balls) => ({
  x: balls.reduce((s, b) => s + b.dx, 0),
  y: balls.reduce((s, b) => s + b.dy, 0),
})
const energy = (balls) => balls.reduce((s, b) => s + (b.dx ** 2 + b.dy ** 2) / 2, 0)

describe('ball-ball collisions', () => {
  it('transfers all velocity in a head-on hit without deviation', () => {
    const physics = new Physics(deterministic, table, seeded(1))
    const a = ball(300, 200, 5, 0)
    const b = ball(330, 200)
    for (let i = 0; i < 10; i++) physics.step([a, b])
    expect(a.dx).toBeCloseTo(0, 6)
    expect(b.dx).toBeCloseTo(5, 6)
  })

  it('scales the transferred impulse with the impact speed', () => {
    const physics = new Physics(deterministic, table, seeded(1))
    const a = ball(300, 200, 1, 0)
    const b = ball(325, 200)
    for (let i = 0; i < 40; i++) physics.step([a, b])
    expect(b.dx).toBeCloseTo(1, 6)
  })

  it.each([0.25, 1, 3])('conserves momentum and energy with deviation scale %f', (scale) => {
    const rng = seeded(7)
    const physics = new Physics({ ...config, deviationScale: scale }, table, rng)
    for (let trial = 0; trial < 200; trial++) {
      const a = ball(400, 200, (rng() - 0.5) * 10, (rng() - 0.5) * 10)
      const b = ball(
        400 + (rng() - 0.5) * 30,
        200 + (rng() - 0.5) * 30,
        (rng() - 0.5) * 10,
        (rng() - 0.5) * 10,
      )
      const balls = [a, b]
      const p0 = momentum(balls)
      const e0 = energy(balls)
      physics.step(balls)
      const p1 = momentum(balls)
      expect(p1.x).toBeCloseTo(p0.x, 8)
      expect(p1.y).toBeCloseTo(p0.y, 8)
      expect(energy(balls)).toBeCloseTo(e0, 8)
    }
  })

  it('does not let a fast ball jump over another one', () => {
    const physics = new Physics(deterministic, table, seeded(1))
    const a = ball(200, 200, 21, 0)
    const b = ball(215, 200)
    physics.step([a, b])
    expect(b.dx).toBeGreaterThan(10)
    expect(a.x).toBeLessThan(b.x)
  })

  it('resolves each pair once', () => {
    const physics = new Physics(deterministic, table, seeded(1))
    const a = ball(300, 200, 2, 0)
    const b = ball(318, 200, -2, 0)
    physics.step([a, b])
    expect(a.dx).toBeCloseTo(-2, 6)
    expect(b.dx).toBeCloseTo(2, 6)
  })
})

describe('walls', () => {
  it('reflects a ball and keeps it inside the table', () => {
    const physics = new Physics(config, table, seeded(1))
    const b = ball(12, 200, -5, 0)
    physics.step([b])
    expect(b.x).toBeGreaterThanOrEqual(config.ballRadius)
    expect(b.dx).toBeGreaterThan(0)
  })

  it('does not flip a ball that is already moving away from the wall', () => {
    const physics = new Physics(config, table, seeded(1))
    const b = ball(5, 200, 3, 0)
    physics.step([b])
    expect(b.dx).toBe(3)
    expect(b.x).toBeGreaterThanOrEqual(config.ballRadius)
  })

  it('bounces off all four sides', () => {
    const noPockets = new Table(config.table, { pocketRadius: 0 }) // keeps the ball from dropping into a corner
    const physics = new Physics(config, noPockets, seeded(1))
    const b = ball(400, 200, 7, 5)
    for (let i = 0; i < 2000; i++) {
      physics.step([b])
      expect(b.x).toBeGreaterThanOrEqual(config.ballRadius)
      expect(b.x).toBeLessThanOrEqual(table.width - config.ballRadius)
      expect(b.y).toBeGreaterThanOrEqual(config.ballRadius)
      expect(b.y).toBeLessThanOrEqual(table.height - config.ballRadius)
    }
  })
})

describe('pockets and friction', () => {
  it('removes every ball that falls in, even in the same step', () => {
    const physics = new Physics(config, table, seeded(1))
    const a = ball(10, 10)
    const b = ball(table.width - 10, table.height - 10)
    const c = ball(400, 200)
    const balls = [a, b, c]
    const pocketed = physics.step(balls)
    expect(pocketed).toEqual(expect.arrayContaining([a, b]))
    expect(balls).toEqual([c])
  })

  it('slows a ball by the friction share every step', () => {
    const physics = new Physics({ ...config, friction: 0.1 }, table, seeded(1))
    const b = ball(400, 200, 10, 0)
    physics.step([b])
    expect(b.dx).toBeCloseTo(9)
    physics.step([b])
    expect(b.dx).toBeCloseTo(8.1)
  })

  it('stops a ball once its speed drops below the threshold', () => {
    const physics = new Physics({ ...config, stopThreshold: 0.1 }, table, seeded(1))
    const b = ball(400, 200, 0.06, 0.06)
    physics.step([b])
    expect(b.isMoving).toBe(false)
  })

  it('keeps a diagonal ball moving while its speed is above the threshold', () => {
    const physics = new Physics({ ...config, stopThreshold: 0.1 }, table, seeded(1))
    const b = ball(400, 200, 0.09, 0.09) // speed 0.127: each axis alone is below 0.1
    physics.step([b])
    expect(b.isMoving).toBe(true)
  })
})

describe('collision deviation', () => {
  it('derives sigma from the speed: 0 at rest, pi/2 at full power, scaled by the setting', () => {
    const physics = new Physics(config, table)
    const full = config.maxVelocity
    expect(physics.sigmaFor(0)).toBe(0)
    expect(physics.sigmaFor(full)).toBeCloseTo(Math.PI / 2)
    expect(physics.sigmaFor(full / 2)).toBeCloseTo(Math.PI / 4)
    expect(physics.sigmaFor(full * 5)).toBeCloseTo(Math.PI / 2) // capped
    expect(new Physics({ ...config, deviationScale: 2 }, table).sigmaFor(full / 2)).toBeCloseTo(
      Math.PI / 2,
    )
  })

  const struckAngleSpread = (speed) => {
    const physics = new Physics(config, table, seeded(11))
    const angles = []
    for (let i = 0; i < 3000; i++) {
      const a = ball(300, 200, speed, 0)
      const b = ball(319, 200)
      physics.step([a, b])
      angles.push(Math.atan2(b.dy, b.dx))
    }
    const mean = angles.reduce((s, x) => s + x, 0) / angles.length
    return Math.sqrt(angles.reduce((s, x) => s + (x - mean) ** 2, 0) / angles.length)
  }

  it('is random for every collision and grows with the impact speed', () => {
    const slow = struckAngleSpread(2)
    const fast = struckAngleSpread(12)
    expect(slow).toBeGreaterThan(0.05)
    expect(fast).toBeGreaterThan(slow * 2)
  })

  it.each([0, 6, 12, 16, 19, 19.9])(
    'keeps the random tilt in more than 99%% of hits (impact offset %f)',
    (offset) => {
      const rng = seeded(21)
      const alpha = Math.asin(offset / 20) // angle between velocity and line of centres
      const normal = { x: Math.cos(alpha), y: Math.sin(alpha) }
      const approach = (axis) => -(axis.x * 1) // velocity (1, 0) towards the target
      let discarded = 0
      const trials = 20000
      for (let i = 0; i < trials; i++) {
        if (!chooseCollisionAxis(normal, approach, Math.PI / 2, rng).tilted) discarded++
      }
      expect(discarded / trials).toBeLessThan(0.01)
    },
  )

  it('keeps every tilted axis a real hit', () => {
    const rng = seeded(5)
    const normal = { x: Math.cos(1.2), y: Math.sin(1.2) }
    const approach = (axis) => -axis.x
    for (let i = 0; i < 5000; i++) {
      const { axis, tilted } = chooseCollisionAxis(normal, approach, 1.5, rng)
      if (tilted) expect(approach(axis)).toBeLessThan(0)
    }
  })
})
