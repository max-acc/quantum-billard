import { describe, expect, it } from 'vitest'
import { Ball } from './Ball.js'
import { DEFAULTS } from './config.js'
import { WELL_SOFTENING, wellPotential } from './gravity.js'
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

describe('quantum tunneling', () => {
  const tunneling = { ...config, tunneling: true, tunnelingStrength: 3 }
  const always = () => 0
  const never = () => 0.999999

  it('lets balls pass through each other instead of colliding', () => {
    const physics = new Physics(tunneling, table, always)
    const events = []
    physics.onEvent = (event) => events.push(event)
    const a = ball(300, 200, 15, 0)
    const b = ball(330, 200)
    const balls = [a, b]
    for (let i = 0; i < 10; i++) physics.step(balls)

    expect(a.dx).toBe(15)
    expect(b.dx).toBe(0)
    expect(a.x).toBeGreaterThan(b.x)
    expect(events.filter((e) => e.type === 'tunnel')).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'tunnel', kind: 'ball' })
    expect(physics.passing.size).toBe(0) // out on the other side
  })

  it('collides normally when the chance is not hit', () => {
    const physics = new Physics({ ...tunneling, deviationScale: 0 }, table, never)
    const a = ball(300, 200, 15, 0)
    const b = ball(330, 200)
    for (let i = 0; i < 10; i++) physics.step([a, b])
    expect(b.dx).toBeCloseTo(15, 6)
    expect(a.dx).toBeCloseTo(0, 6)
  })

  it('never tunnels while the effect is off', () => {
    const physics = new Physics({ ...config, tunneling: false }, table, always)
    const events = []
    physics.onEvent = (event) => events.push(event)
    const a = ball(300, 200, 15, 0)
    const b = ball(330, 200)
    for (let i = 0; i < 10; i++) physics.step([a, b])
    expect(events.some((e) => e.type === 'tunnel')).toBe(false)
    expect(b.dx).toBeGreaterThan(5)
  })

  it('does not collide with the ball it is passing through, but with others', () => {
    const physics = new Physics(
      tunneling,
      table,
      (() => {
        let calls = 0
        return () => (calls++ === 0 ? 0 : 0.999999) // tunnel through the first ball only
      })(),
    )
    const a = ball(300, 200, 12, 0)
    const b = ball(330, 200)
    const c = ball(380, 200)
    const balls = [a, b, c]
    for (let i = 0; i < 20; i++) physics.step(balls)
    expect(b.dx).toBe(0) // untouched
    expect(c.dx).toBeGreaterThan(5) // struck by the passing ball
  })

  it('lets a ball through the cushion to the opposite side with the same velocity', () => {
    const physics = new Physics(tunneling, table, always)
    const events = []
    physics.onEvent = (event) => events.push(event)
    const b = ball(12, 200, -15, 0)
    physics.step([b])
    expect(events[0]).toMatchObject({ type: 'tunnel', kind: 'wall' })
    expect(events[0].to.x).toBe(table.width - config.ballRadius) // re-emerges at the far cushion
    expect(b.x).toBeGreaterThan(table.width / 2) // and keeps moving from there
    expect(b.dx).toBe(-15)
  })

  it('bounces off the cushion when it does not tunnel', () => {
    const physics = new Physics(tunneling, table, never)
    const b = ball(12, 200, -15, 0)
    physics.step([b])
    expect(b.dx).toBeGreaterThan(0)
    expect(b.x).toBeGreaterThanOrEqual(config.ballRadius)
  })

  it('is much more likely for fast balls and grows with the strength', () => {
    const base = new Physics({ ...config, tunneling: true, tunnelingStrength: 1 }, table)
    const strong = new Physics({ ...config, tunneling: true, tunnelingStrength: 3 }, table)
    const width = config.ballRadius * 2
    expect(base.tunnelProbability(15, width)).toBeGreaterThan(
      base.tunnelProbability(5, width) * 1.5,
    )
    expect(strong.tunnelProbability(8, width)).toBeGreaterThan(base.tunnelProbability(8, width))
    expect(base.tunnelProbability(config.maxVelocity, width)).toBe(1)
  })
})

describe('events and measurement', () => {
  it('reports every resolved collision with its angles and sigma', () => {
    const physics = new Physics({ ...config, deviationScale: 0 }, table, seeded(1))
    const events = []
    physics.onEvent = (event) => events.push(event)
    physics.step([ball(300, 200, 10, 0), ball(325, 200)])
    const hits = events.filter((e) => e.type === 'collision')
    expect(hits).toHaveLength(1)
    expect(hits[0].sigma).toBe(0)
    expect(hits[0].axisAngle).toBeCloseTo(hits[0].normalAngle)
    expect(hits[0].x).toBeGreaterThan(300)
  })

  it('reports a wider spread for a harder hit', () => {
    const sigmas = [3, 15].map((speed) => {
      const physics = new Physics(config, table, seeded(1))
      let sigma = 0
      physics.onEvent = (event) => event.type === 'collision' && (sigma = event.sigma)
      physics.step([ball(300, 200, speed, 0), ball(322, 200)])
      return sigma
    })
    expect(sigmas[1]).toBeGreaterThan(sigmas[0])
  })

  it('lets a moving ball drift and resets it when it hits a ball or a cushion', () => {
    const physics = new Physics(config, table, seeded(1))
    const mover = ball(400, 200, 2, 0)
    for (let i = 0; i < 5; i++) physics.step([mover])
    expect(mover.sinceMeasured).toBe(5)

    const wall = ball(11, 200, -3, 0)
    wall.sinceMeasured = 40
    physics.step([wall])
    expect(wall.sinceMeasured).toBe(0)

    const a = ball(300, 200, 5, 0)
    const b = ball(322, 200)
    a.sinceMeasured = 30
    b.sinceMeasured = 30
    physics.step([a, b])
    expect(a.sinceMeasured).toBe(0)
    expect(b.sinceMeasured).toBe(0)
  })

  it('keeps a ball at rest sharp', () => {
    const physics = new Physics(config, table, seeded(1))
    const rest = ball(400, 200)
    rest.sinceMeasured = 99
    physics.step([rest])
    expect(rest.sinceMeasured).toBe(0)
  })
})

describe('gravity wells', () => {
  const free = new Table(config.table, { pocketRadius: 0 })
  const gravityConfig = { ...config, gravity: true, gravityStrength: 800 }
  const physicsWith = (wells, overrides = {}) => {
    const physics = new Physics({ ...gravityConfig, ...overrides }, free, seeded(1))
    physics.wells = wells
    return physics
  }
  const well = (x, y, sign = 1) => ({ id: 1, x, y, sign })

  it('bends the path of a moving ball towards an attractor', () => {
    const physics = physicsWith([well(400, 300)])
    const b = ball(200, 200, 6, 0)
    for (let i = 0; i < 20; i++) physics.step([b])
    expect(b.dy).toBeGreaterThan(0.3)
    expect(b.y).toBeGreaterThan(200)
  })

  it('pushes a ball away from a repeller', () => {
    const physics = physicsWith([well(400, 300, -1)])
    const b = ball(200, 200, 6, 0)
    for (let i = 0; i < 20; i++) physics.step([b])
    expect(b.dy).toBeLessThan(-0.3)
  })

  it('does nothing while gravity is switched off', () => {
    const physics = physicsWith([well(400, 300)], { gravity: false })
    const b = ball(200, 200, 6, 0)
    for (let i = 0; i < 20; i++) physics.step([b])
    expect(b.dy).toBe(0)
  })

  it('keeps a ball on a circular orbit (energy and radius stay put)', () => {
    const physics = physicsWith([well(400, 200)])
    const r = 100
    const speed = Math.sqrt((800 * r * r) / (r * r + WELL_SOFTENING * WELL_SOFTENING) ** 1.5) // v^2 = a * r for a circular orbit
    const b = ball(400 + r, 200, 0, speed)
    const energy = () =>
      (b.dx ** 2 + b.dy ** 2) / 2 + wellPotential(Math.hypot(b.x - 400, b.y - 200), 800)
    const e0 = energy()
    for (let i = 0; i < 1500; i++) {
      physics.step([b])
      const radius = Math.hypot(b.x - 400, b.y - 200)
      expect(Math.abs(radius - r)).toBeLessThan(3)
    }
    expect(Math.abs(energy() - e0) / Math.abs(e0)).toBeLessThan(0.02)
  })

  it('does not drag a resting ball with a weak pull, but sets it going with a strong one', () => {
    const physics = physicsWith([well(400, 200)], { stopThreshold: 0.1 })
    const far = ball(100, 200) // pull ~0.009 per step, below the stop threshold
    const near = ball(430, 200) // pull ~0.4 per step
    for (let i = 0; i < 10; i++) physics.step([far, near])
    expect(far.isMoving).toBe(false)
    expect(far.x).toBe(100)
    expect(near.x).toBeLessThan(430)
  })

  it('lets a ball settle in the centre of a well with friction', () => {
    const physics = physicsWith([well(400, 200)], { friction: 0.03, stopThreshold: 0.1 })
    const b = ball(480, 200, 0, 1)
    for (let i = 0; i < 4000; i++) physics.step([b])
    expect(Math.hypot(b.x - 400, b.y - 200)).toBeLessThan(12)
    expect(b.isMoving).toBe(false)
  })

  it('makes balls attract each other with equal and opposite pulls', () => {
    const physics = new Physics(
      { ...config, ballGravity: true, ballGravityStrength: 1000 },
      free,
      seeded(1),
    )
    const a = ball(380, 200)
    const b = ball(420, 200)
    for (let i = 0; i < 5; i++) physics.step([a, b])
    expect(a.dx).toBeGreaterThan(0)
    expect(b.dx).toBeLessThan(0)
    expect(a.dx + b.dx).toBeCloseTo(0, 10)
  })

  it('caps the speed of a ball falling into a strong well', () => {
    const physics = physicsWith([well(400, 200)], { gravityStrength: 3000 })
    const b = ball(436, 200, 0, 0)
    let fastest = 0
    for (let i = 0; i < 200; i++) {
      physics.step([b])
      fastest = Math.max(fastest, Math.hypot(b.dx, b.dy))
    }
    expect(fastest).toBeLessThanOrEqual(config.maxVelocity * 2 + 1e-9)
  })
})

describe('predictPath', () => {
  const free = new Table(config.table, { pocketRadius: 0 })
  const gravityConfig = { ...config, friction: 0.005, gravity: true, gravityStrength: 800 }

  it('follows exactly the path the simulation takes', () => {
    const physics = new Physics(gravityConfig, free, seeded(1))
    physics.wells = [{ id: 1, x: 450, y: 250, sign: 1 }]
    const path = physics.predictPath(200, 150, 9, 2, 600)
    expect(path.length).toBeGreaterThan(20)

    const b = ball(200, 150, 9, 2)
    for (let step = 0; step < 25; step++) {
      physics.step([b])
      const nearest = Math.min(...path.map((p) => Math.hypot(p.x - b.x, p.y - b.y)))
      expect(nearest).toBeLessThan(1e-6)
    }
  })

  it('is a straight line without wells and stops after the requested length', () => {
    const physics = new Physics({ ...gravityConfig, friction: 0 }, free, seeded(1))
    const path = physics.predictPath(200, 200, 8, 0, 100)
    for (const point of path) expect(point.y).toBeCloseTo(200, 10)
    const end = path[path.length - 1]
    expect(end.x - 200).toBeGreaterThanOrEqual(100)
    expect(end.x - 200).toBeLessThan(110)
  })

  it('ends at the cushion and for a ball that is too slow to move', () => {
    const physics = new Physics(
      { ...gravityConfig, friction: 0, stopThreshold: 0.1 },
      free,
      seeded(1),
    )
    const toWall = physics.predictPath(700, 200, 15, 0, 10000)
    expect(toWall[toWall.length - 1].x).toBeLessThan(800 - config.ballRadius + 1e-9)
    expect(physics.predictPath(300, 200, 0.01, 0, 100)).toHaveLength(1)
  })

  it('bends towards an attractor and away from a repeller', () => {
    const physics = new Physics(gravityConfig, free, seeded(1))
    physics.wells = [{ id: 1, x: 400, y: 300, sign: 1 }]
    const towards = physics.predictPath(200, 200, 8, 0, 200)
    physics.wells = [{ id: 1, x: 400, y: 300, sign: -1 }]
    const away = physics.predictPath(200, 200, 8, 0, 200)
    expect(towards[towards.length - 1].y).toBeGreaterThan(200)
    expect(away[away.length - 1].y).toBeLessThan(200)
  })
})
