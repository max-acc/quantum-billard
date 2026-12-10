import { describe, expect, it } from 'vitest'
import { Ball } from './Ball.js'
import { DEFAULTS } from './config.js'
import { Physics } from './Physics.js'
import { Table } from './Table.js'
import { seeded } from './testUtils.js'

const config = { ...DEFAULTS, friction: 1, stopThreshold: 0 }
const table = new Table(config.table, config.pocketRadius)
const ball = (x, y, dx = 0, dy = 0, color = 'red') =>
  Object.assign(new Ball({ x, y, color }), { dx, dy })
const momentum = (balls) => ({
  x: balls.reduce((s, b) => s + b.dx, 0),
  y: balls.reduce((s, b) => s + b.dy, 0),
})
const energy = (balls) => balls.reduce((s, b) => s + (b.dx ** 2 + b.dy ** 2) / 2, 0)

describe('ball-ball collisions', () => {
  it('transfers all velocity in a head-on hit without deviation', () => {
    const physics = new Physics(config, table, seeded(1))
    physics.sigma = 0
    const a = ball(300, 200, 5, 0)
    const b = ball(330, 200)
    for (let i = 0; i < 10; i++) physics.step([a, b])
    expect(a.dx).toBeCloseTo(0, 6)
    expect(b.dx).toBeCloseTo(5, 6)
  })

  it('scales the transferred impulse with the impact speed', () => {
    const physics = new Physics(config, table, seeded(1))
    physics.sigma = 0
    const a = ball(300, 200, 1, 0)
    const b = ball(325, 200)
    for (let i = 0; i < 40; i++) physics.step([a, b])
    expect(b.dx).toBeCloseTo(1, 6)
  })

  it.each([0.1, 0.8, Math.PI / 2])('conserves momentum and energy with sigma %f', (sigma) => {
    const rng = seeded(7)
    const physics = new Physics(config, table, rng)
    physics.sigma = sigma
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
    const physics = new Physics(config, table, seeded(1))
    physics.sigma = 0
    const a = ball(200, 200, 21, 0)
    const b = ball(215, 200)
    physics.step([a, b])
    expect(b.dx).toBeGreaterThan(10)
    expect(a.x).toBeLessThan(b.x)
  })

  it('resolves each pair once', () => {
    const physics = new Physics(config, table, seeded(1))
    physics.sigma = 0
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
    const noPockets = new Table(config.table, 0) // keeps the ball from dropping into a corner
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
