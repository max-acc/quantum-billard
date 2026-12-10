import { Ball } from './Ball.js'
import { BALL_SETUP, DEFAULTS } from './config.js'
import { rotate, sampleDeviation, scaleRange } from './math.js'
import { Physics } from './Physics.js'
import { Table } from './Table.js'

/** The simulation advances in fixed steps of this many ms, independent of the display rate. */
export const FIXED_STEP = 1000 / 60
const MAX_STEPS_PER_FRAME = 6 // avoids a burst of steps after the tab was in the background
const EPSILON = 1e-6 // absorbs floating-point error when time is split into steps

export class Game {
  constructor(config = DEFAULTS, rng = Math.random) {
    this.config = config
    this.rng = rng
    this.table = new Table(config.table, config.pocketRadius)
    this.physics = new Physics(config, this.table, rng)
    this.accumulator = 0
    this.reset()
  }

  /** Racks the balls again and starts a new game. */
  reset() {
    this.balls = BALL_SETUP.map((setup) => new Ball(setup))
    this.whiteBall = this.balls[0]
    this.whiteInGame = true
    this.result = null // 'won' | 'lost' once the black ball is pocketed
    this.physics.sigma = this.config.defaultSigma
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

    const maxSpeed = Math.hypot(this.config.maxVelocity, this.config.maxVelocity)
    this.physics.sigma = scaleRange(speed, 0, maxSpeed, 0, Math.PI / 2)

    const deviated = rotate(dx, dy, sampleDeviation(this.physics.sigma, this.rng))
    ball.dx = deviated.x
    ball.dy = deviated.y
  }

  /** Velocity and normalised power (0..1) a shot with this aim vector would have. */
  previewShot(aim) {
    const { maxVelocity, shotScale } = this.config
    const dx = clamp(-aim.x / shotScale, maxVelocity)
    const dy = clamp(-aim.y / shotScale, maxVelocity)
    const power = Math.hypot(dx, dy) / Math.hypot(maxVelocity, maxVelocity)
    return { dx, dy, power }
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

function clamp(value, limit) {
  return Math.max(-limit, Math.min(limit, value))
}
