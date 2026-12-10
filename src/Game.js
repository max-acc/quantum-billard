import { Ball } from './Ball.js'
import { BALL_SETUP, DEFAULTS } from './config.js'
import { rotate, sampleDeviation, standardNormal } from './math.js'
import { MAX_WELLS } from './gravity.js'
import { Physics } from './Physics.js'
import { relativeSpeedUncertainty } from './quantum.js'
import { Table } from './Table.js'

/** The simulation advances in fixed steps of this many ms, independent of the display rate. */
export const FIXED_STEP = 1000 / 60
const MAX_STEPS_PER_FRAME = 6 // avoids a burst of steps after the tab was in the background
const EPSILON = 1e-6 // absorbs floating-point error when time is split into steps

export class Game {
  constructor(config = DEFAULTS, rng = Math.random) {
    this.config = config
    this.rng = rng
    this.table = new Table(config.table, config)
    this.physics = new Physics(config, this.table, rng)
    /** Receives the physics events (collisions, tunneling) for visual effects. */
    this.onEvent = null
    this.physics.onEvent = (event) => this.onEvent?.(event)
    /** Gravity wells { id, x, y, sign }; they stay when the balls are racked again. */
    this.wells = []
    this.physics.wells = this.wells
    this.nextWellId = 1
    this.accumulator = 0
    this.reset()
  }

  /** Racks the balls again and starts a new game. */
  reset() {
    this.balls = BALL_SETUP.map((setup) => new Ball(setup))
    this.whiteBall = this.balls[0]
    this.whiteInGame = true
    this.result = null // 'won' | 'lost' once the black ball is pocketed
    this.physics.reset()
  }

  /**
   * Places a well on the table (`sign` +1 attracts, -1 repels).
   * @returns {boolean} false if the position is off the table or the limit is reached
   */
  addWell(x, y, sign) {
    const { width, height } = this.table
    if (this.wells.length >= MAX_WELLS || x < 0 || x > width || y < 0 || y > height) return false
    this.wells.push({ id: this.nextWellId++, x, y, sign: sign >= 0 ? 1 : -1 })
    return true
  }

  /** The well closest to (x, y) within `radius`, or null. */
  wellAt(x, y, radius = 18) {
    let best = null
    let bestDistance = radius
    for (const well of this.wells) {
      const distance = Math.hypot(well.x - x, well.y - y)
      if (distance <= bestDistance) {
        best = well
        bestDistance = distance
      }
    }
    return best
  }

  removeWell(well) {
    const index = this.wells.indexOf(well)
    if (index >= 0) this.wells.splice(index, 1)
  }

  clearWells() {
    this.wells.length = 0 // keep the array: the physics shares it
  }

  get areBallsAtRest() {
    return this.balls.every((ball) => !ball.isMoving)
  }

  get canShoot() {
    return this.result === null && this.whiteInGame && this.areBallsAtRest
  }

  /** Advances the simulation by `elapsed` ms using fixed steps. */
  update(elapsed = FIXED_STEP) {
    this.accumulator += Math.min(elapsed, FIXED_STEP * MAX_STEPS_PER_FRAME)
    while (this.accumulator >= FIXED_STEP - EPSILON) {
      this.accumulator -= FIXED_STEP
      this.#step()
    }
  }

  #step() {
    const pocketed = this.physics.step(this.balls)
    for (const ball of pocketed) this.#handlePocketed(ball)

    if (this.result === null && !this.whiteInGame && this.areBallsAtRest) this.#respawnWhite()
  }

  #handlePocketed(ball) {
    if (ball.isWhite) {
      this.whiteInGame = false
    } else if (ball.isBlack && this.result === null) {
      // Sinking the black ball wins only once every coloured ball is gone.
      const coloured = this.balls.filter((b) => !b.isWhite && !b.isBlack)
      this.result = coloured.length === 0 ? 'won' : 'lost'
    }
  }

  /**
   * Hits the white ball. `aim` is the vector from the white ball to the cursor;
   * the ball is shot in the opposite direction, with a quantum angular deviation.
   */
  shoot(aim) {
    if (!this.canShoot) return

    const ball = this.whiteBall
    const { dx, dy } = this.previewShot(aim)
    const speed = Math.hypot(dx, dy)
    if (speed < this.config.stopThreshold) return // too weak to move the ball

    const { sigma, relativeSpeed } = this.shotUncertainty(speed)

    const deviated = rotate(dx, dy, sampleDeviation(sigma, this.rng))
    let factor = 1
    if (relativeSpeed > 0) factor = Math.max(0, 1 + standardNormal(this.rng) * relativeSpeed)
    // The extra uncertainty may push the speed over the limit, but never past it.
    factor = Math.min(factor, this.config.maxVelocity / speed)

    ball.dx = deviated.x * factor
    ball.dy = deviated.y * factor
    ball.sinceMeasured = 0
  }

  /**
   * How uncertain a shot at `speed` is: `sigma` is the width of the random direction
   * (radians); with Heisenberg mode `relativeSpeed` is the relative width of the speed.
   */
  shotUncertainty(speed) {
    const sigma = this.physics.sigmaFor(speed)
    const relativeSpeed = this.config.heisenberg
      ? relativeSpeedUncertainty(sigma, this.config.heisenbergConstant)
      : 0
    return { sigma, relativeSpeed }
  }

  /**
   * Velocity and normalised power (0..1) a shot with this aim vector would have.
   * The speed is capped as a whole, so the maximum power is the same in every direction.
   */
  previewShot(aim) {
    const { maxVelocity, shotScale } = this.config
    const distance = Math.hypot(aim.x, aim.y)
    if (distance === 0) return { dx: 0, dy: 0, power: 0 }

    const speed = Math.min(distance / shotScale, maxVelocity)
    return {
      dx: (-aim.x / distance) * speed,
      dy: (-aim.y / distance) * speed,
      power: speed / maxVelocity,
    }
  }

  /** Puts the white ball back at its start, or at the nearest free spot if that is taken. */
  #respawnWhite() {
    const ball = this.whiteBall
    const spot = this.#findFreeSpot(this.config.whiteStart.x, this.table.centerY)
    ball.stop()
    ball.x = spot.x
    ball.y = spot.y
    this.balls.unshift(ball)
    this.whiteInGame = true
  }

  #findFreeSpot(startX, startY) {
    const { ballRadius } = this.config
    const step = ballRadius
    const { width, height } = this.table

    for (let ring = 0; ring < Math.max(width, height) / step; ring++) {
      for (let i = -ring; i <= ring; i++) {
        for (let j = -ring; j <= ring; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue // only the new ring
          const x = startX + i * step
          const y = startY + j * step
          if (this.#isFree(x, y)) return { x, y }
        }
      }
    }
    return { x: startX, y: startY }
  }

  #isFree(x, y) {
    const { ballRadius } = this.config
    const { width, height, pockets, pocketRadius } = this.table
    if (x < ballRadius || x > width - ballRadius || y < ballRadius || y > height - ballRadius) {
      return false
    }
    if (pockets.some((p) => Math.hypot(p.x - x, p.y - y) < pocketRadius + ballRadius)) return false
    return this.balls.every((b) => Math.hypot(b.x - x, b.y - y) >= ballRadius * 2)
  }
}
