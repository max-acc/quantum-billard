import { describe, expect, it } from 'vitest'
import { Ball } from './Ball.js'
import { DEFAULTS } from './config.js'
import { FIXED_STEP, Game } from './Game.js'
import { MAX_WELLS } from './gravity.js'
import { seeded } from './testUtils.js'

const snapshot = (game) => game.balls.map((b) => [b.x, b.y, b.dx, b.dy])
const shotAim = { x: -120, y: 15 }

describe('fixed timestep', () => {
  it('runs the same simulation however the time is sliced', () => {
    const a = new Game(DEFAULTS, seeded(5))
    const b = new Game(DEFAULTS, seeded(5))
    a.shoot(shotAim)
    b.shoot(shotAim)
    for (let i = 0; i < 90; i++) a.update(FIXED_STEP)
    for (let i = 0; i < 180; i++) b.update(FIXED_STEP / 2)
    expect(snapshot(b)).toEqual(snapshot(a))
  })

  it('carries leftover time over to the next frame', () => {
    const a = new Game(DEFAULTS, seeded(5))
    const b = new Game(DEFAULTS, seeded(5))
    a.shoot(shotAim)
    b.shoot(shotAim)
    a.update(FIXED_STEP * 3)
    for (let i = 0; i < 3; i++) b.update(FIXED_STEP)
    expect(snapshot(b)).toEqual(snapshot(a))
  })

  it('caps the catch-up after a long pause', () => {
    const a = new Game(DEFAULTS, seeded(5))
    const b = new Game(DEFAULTS, seeded(5))
    a.shoot(shotAim)
    b.shoot(shotAim)
    a.update(60_000)
    for (let i = 0; i < 6; i++) b.update(FIXED_STEP)
    expect(snapshot(a)).toEqual(snapshot(b))
  })
})

describe('shooting', () => {
  it('shoots away from the cursor', () => {
    const game = new Game(DEFAULTS, seeded(1))
    game.shoot({ x: -150, y: 0 })
    expect(game.whiteBall.dx).toBeGreaterThan(0)
  })

  it('ignores a second shot while the balls are moving', () => {
    const game = new Game(DEFAULTS, seeded(1))
    game.shoot(shotAim)
    const velocity = [game.whiteBall.dx, game.whiteBall.dy]
    game.shoot({ x: 100, y: -100 })
    expect([game.whiteBall.dx, game.whiteBall.dy]).toEqual(velocity)
  })

  it('ignores a shot that is too weak to move the ball', () => {
    const game = new Game(DEFAULTS, seeded(1))
    game.shoot({ x: -0.5, y: 0 })
    expect(game.whiteBall.isMoving).toBe(false)
    expect(game.canShoot).toBe(true)
  })

  it('never exceeds the maximum power', () => {
    const game = new Game(DEFAULTS, seeded(1))
    expect(game.previewShot({ x: -5000, y: -5000 }).power).toBeCloseTo(1)
  })

  it('reaches the same maximum speed in every direction', () => {
    const game = new Game(DEFAULTS, seeded(1))
    for (let degrees = 0; degrees < 360; degrees += 15) {
      const angle = (degrees * Math.PI) / 180
      const { dx, dy, power } = game.previewShot({
        x: Math.cos(angle) * 400,
        y: Math.sin(angle) * 400,
      })
      expect(Math.hypot(dx, dy)).toBeCloseTo(DEFAULTS.maxVelocity)
      expect(power).toBeCloseTo(1)
    }
  })

  it('scales the power with the aim distance, independent of direction', () => {
    const game = new Game(DEFAULTS, seeded(1))
    const half = (DEFAULTS.maxVelocity * DEFAULTS.shotScale) / 2
    expect(game.previewShot({ x: -half, y: 0 }).power).toBeCloseTo(0.5)
    expect(game.previewShot({ x: 0, y: half }).power).toBeCloseTo(0.5)
    expect(game.previewShot({ x: half / Math.SQRT2, y: half / Math.SQRT2 }).power).toBeCloseTo(0.5)
  })

  it('handles a cursor exactly on the ball', () => {
    const game = new Game(DEFAULTS, seeded(1))
    expect(game.previewShot({ x: 0, y: 0 })).toEqual({ dx: 0, dy: 0, power: 0 })
  })
})

describe('white ball', () => {
  it('respawns on a free spot when its start is occupied', () => {
    const game = new Game(DEFAULTS, seeded(1))
    const blocker = new Ball({ x: DEFAULTS.whiteStart.x, y: game.table.centerY, color: 'red' })
    game.whiteBall.x = 5
    game.whiteBall.y = 5
    game.balls = [game.whiteBall, blocker]

    game.update(FIXED_STEP)

    expect(game.whiteInGame).toBe(true)
    expect(game.balls).toContain(game.whiteBall)
    const distance = Math.hypot(game.whiteBall.x - blocker.x, game.whiteBall.y - blocker.y)
    expect(distance).toBeGreaterThanOrEqual(DEFAULTS.ballRadius * 2)
    expect(game.areBallsAtRest).toBe(true)
  })

  it('waits for the balls to stop before respawning', () => {
    const game = new Game(DEFAULTS, seeded(1))
    const mover = new Ball({ x: 400, y: 200, color: 'red' })
    mover.dx = 3
    game.whiteBall.x = 5
    game.whiteBall.y = 5
    game.balls = [game.whiteBall, mover]
    game.update(FIXED_STEP)
    expect(game.whiteInGame).toBe(false)
    expect(game.canShoot).toBe(false)
  })
})

describe('black ball', () => {
  const pocketBlack = (others) => {
    const game = new Game(DEFAULTS, seeded(1))
    const black = new Ball({ x: 5, y: 5, color: 'black' })
    game.balls = [
      game.whiteBall,
      black,
      ...others.map((color) => new Ball({ x: 400, y: 200, color })),
    ]
    game.update(FIXED_STEP)
    return game
  }

  it('loses when sunk while coloured balls remain', () => {
    expect(pocketBlack(['red']).result).toBe('lost')
  })

  it('wins when sunk after every coloured ball', () => {
    expect(pocketBlack([]).result).toBe('won')
  })

  it('blocks shooting until the game is reset', () => {
    const game = pocketBlack(['red'])
    expect(game.canShoot).toBe(false)
    game.reset()
    expect(game.result).toBe(null)
    expect(game.balls).toHaveLength(8)
    expect(game.canShoot).toBe(true)
  })
})

describe('Heisenberg mode', () => {
  const speeds = (config, aim, n = 3000) => {
    const game = new Game(config, seeded(9))
    const out = []
    for (let i = 0; i < n; i++) {
      game.whiteBall.stop()
      game.shoot(aim)
      out.push(Math.hypot(game.whiteBall.dx, game.whiteBall.dy))
    }
    return out
  }
  const relativeSpread = (values) => {
    const mean = values.reduce((s, x) => s + x, 0) / values.length
    const std = Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / values.length)
    return std / mean
  }
  const on = { ...DEFAULTS, heisenberg: true, heisenbergConstant: 0.12 }

  it('does not change the speed of a shot while it is off', () => {
    const values = speeds({ ...DEFAULTS, heisenberg: false }, { x: -90, y: 0 }, 200)
    expect(relativeSpread(values)).toBeLessThan(1e-9)
  })

  it('makes gentle shots more uncertain in power than hard ones', () => {
    const gentle = relativeSpread(speeds(on, { x: -60, y: 0 }))
    const hard = relativeSpread(speeds(on, { x: -200, y: 0 }))
    expect(gentle).toBeGreaterThan(0.15)
    expect(gentle).toBeGreaterThan(hard * 2)
  })

  it('never exceeds the maximum speed', () => {
    for (const speed of speeds(on, { x: -5000, y: 0 }, 1000)) {
      expect(speed).toBeLessThanOrEqual(DEFAULTS.maxVelocity + 1e-9)
    }
  })

  it('reports the uncertainty of a shot', () => {
    const game = new Game(on, seeded(1))
    const sharp = game.shotUncertainty(5)
    const blurry = game.shotUncertainty(18)
    expect(sharp.relativeSpeed).toBeGreaterThan(blurry.relativeSpeed)
    expect(sharp.relativeSpeed * sharp.sigma).toBeCloseTo(0.12, 6)
    expect(new Game(DEFAULTS, seeded(1)).shotUncertainty(5).relativeSpeed).toBe(0)
  })

  it('collapses the ball when it is shot', () => {
    const game = new Game(DEFAULTS, seeded(1))
    game.whiteBall.sinceMeasured = 50
    game.shoot({ x: -100, y: 0 })
    expect(game.whiteBall.sinceMeasured).toBe(0)
  })
})

describe('game events', () => {
  it('forwards physics events', () => {
    const game = new Game(DEFAULTS, seeded(1))
    const events = []
    game.onEvent = (event) => events.push(event)
    game.balls = [
      Object.assign(game.whiteBall, { x: 300, y: 200, dx: 10, dy: 0 }),
      new Ball({ x: 325, y: 200, color: 'red' }),
    ]
    game.update(FIXED_STEP * 3)
    expect(events.some((e) => e.type === 'collision')).toBe(true)
  })

  it('forgets balls that were passing through each other when it is reset', () => {
    const game = new Game({ ...DEFAULTS, tunneling: true }, seeded(1))
    game.physics.passing.add('1:2')
    game.reset()
    expect(game.physics.passing.size).toBe(0)
  })
})

describe('wells', () => {
  it('adds, finds and removes wells', () => {
    const game = new Game(DEFAULTS, seeded(1))
    expect(game.addWell(400, 200, 1)).toBe(true)
    expect(game.addWell(100, 100, -1)).toBe(true)
    expect(game.wells.map((w) => w.sign)).toEqual([1, -1])
    expect(game.wells[0].id).not.toBe(game.wells[1].id)

    expect(game.wellAt(405, 195)).toBe(game.wells[0])
    expect(game.wellAt(300, 300)).toBe(null)

    game.removeWell(game.wells[0])
    expect(game.wells).toHaveLength(1)
    game.clearWells()
    expect(game.wells).toHaveLength(0)
  })

  it('refuses wells off the table and beyond the limit', () => {
    const game = new Game(DEFAULTS, seeded(1))
    expect(game.addWell(-5, 100, 1)).toBe(false)
    expect(game.addWell(100, 500, 1)).toBe(false)
    for (let i = 0; i < MAX_WELLS; i++) expect(game.addWell(100 + i * 50, 200, 1)).toBe(true)
    expect(game.addWell(50, 50, 1)).toBe(false)
    expect(game.wells).toHaveLength(MAX_WELLS)
  })

  it('shares the wells with the physics, also after clearing, and keeps them on reset', () => {
    const game = new Game({ ...DEFAULTS, gravity: true }, seeded(1))
    game.addWell(300, 300, 1)
    expect(game.physics.wells).toBe(game.wells)
    game.reset()
    expect(game.wells).toHaveLength(1)
    game.clearWells()
    expect(game.physics.wells).toHaveLength(0)
  })

  it('bends a shot while the game runs', () => {
    const game = new Game({ ...DEFAULTS, gravity: true, gravityStrength: 1500 }, seeded(1))
    game.balls = [Object.assign(game.whiteBall, { x: 150, y: 200, dx: 7, dy: 0 })]
    game.addWell(400, 300, 1)
    for (let i = 0; i < 40; i++) game.update(FIXED_STEP)
    expect(game.whiteBall.dy).toBeGreaterThan(0.5)
  })
})
