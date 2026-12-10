import { rotate, sampleDeviation } from './math.js'
import { tunnelingProbability } from './quantum.js'

// Effective Planck constant of the tunneling effect (times the tunneling strength setting).
const TUNNELING_HBAR = 330

// A tilted collision axis must still be a hit; re-draw the angle until it is.
// Falling back to the true axis after this many tries happens in well under 1% of hits.
const MAX_TILT_ATTEMPTS = 10

/**
 * Picks the axis a collision acts along: the line of centres `normal`, tilted by a
 * random angle of width `sigma`. `approach(axis)` is the closing speed along an axis
 * (negative while the balls approach).
 * @returns {{ axis: {x: number, y: number}, tilted: boolean }}
 */
export function chooseCollisionAxis(normal, approach, sigma, rng = Math.random) {
  for (let attempt = 0; attempt < MAX_TILT_ATTEMPTS; attempt++) {
    const axis = rotate(normal.x, normal.y, sampleDeviation(sigma, rng))
    if (approach(axis) < 0) return { axis, tilted: true }
  }
  return { axis: normal, tilted: false }
}

const pairKey = (a, b) => (a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`)

/** Advances the simulation by one fixed step and reports pocketed balls. */
export class Physics {
  constructor(config, table, rng = Math.random) {
    this.config = config
    this.table = table
    this.rng = rng
    /** Receives { type: 'collision' | 'tunnel', ... } events (for visual effects). */
    this.onEvent = null
    // Pairs of balls currently passing through each other (they tunneled).
    this.passing = new Set()
  }

  /** Forgets state that belongs to a running game (call when the balls are re-racked). */
  reset() {
    this.passing.clear()
  }

  /**
   * Chance that a ball with kinetic energy from `normalSpeed` gets through a barrier of the
   * given thickness: the barrier is as high as a full-power shot, so slow balls rarely tunnel.
   */
  tunnelProbability(normalSpeed, width) {
    const { maxVelocity, tunnelingStrength } = this.config
    const hbar = TUNNELING_HBAR * tunnelingStrength
    return tunnelingProbability(
      (normalSpeed * normalSpeed) / 2,
      (maxVelocity * maxVelocity) / 2,
      width,
      hbar,
    )
  }

  /**
   * Width (radians) of the random angular deviation for something moving at `speed`:
   * linear from 0 at rest to pi/2 at the maximum shot speed, times `deviationScale`.
   */
  sigmaFor(speed) {
    const { maxVelocity, deviationScale } = this.config
    return Math.min(speed / maxVelocity, 1) * (Math.PI / 2) * deviationScale
  }

  /** @returns {Ball[]} balls that fell into a pocket during this step */
  step(balls) {
    const { friction, stopThreshold, ballRadius } = this.config
    const keep = 1 - friction // share of the speed kept per step

    for (const ball of balls) {
      ball.dx *= keep
      ball.dy *= keep
      if (Math.hypot(ball.dx, ball.dy) < stopThreshold) ball.stop()
      // A ball at rest is known exactly; a moving one drifts into a cloud until it is measured.
      ball.sinceMeasured = ball.isMoving ? ball.sinceMeasured + 1 : 0
    }

    // Move in sub-steps so a fast ball can never jump over another one.
    const fastest = Math.max(0, ...balls.map((ball) => Math.hypot(ball.dx, ball.dy)))
    const substeps = Math.max(1, Math.ceil(fastest / (ballRadius / 2)))

    const pocketed = []
    for (let s = 0; s < substeps; s++) {
      for (const ball of [...balls]) {
        ball.x += ball.dx / substeps
        ball.y += ball.dy / substeps

        if (this.#inPocket(ball)) {
          pocketed.push(ball)
          balls.splice(balls.indexOf(ball), 1)
        } else {
          this.#bounceOffWalls(ball)
        }
      }

      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const key = pairKey(balls[i], balls[j])
          if (!this.#overlaps(balls[i], balls[j])) {
            this.passing.delete(key) // they have come out on the other side
          } else if (!this.passing.has(key)) {
            this.#collide(balls[i], balls[j])
          }
        }
      }
    }

    return pocketed
  }

  #bounceOffWalls(ball) {
    const { ballRadius, wallRestitution } = this.config
    const { width, height } = this.table

    if (ball.x < ballRadius) {
      if (ball.dx < 0 && this.#tunnelThroughWall(ball, 'x', width - ballRadius)) return
      ball.x = ballRadius
      if (ball.dx < 0) this.#bounce(ball, 'dx', wallRestitution)
    } else if (ball.x > width - ballRadius) {
      if (ball.dx > 0 && this.#tunnelThroughWall(ball, 'x', ballRadius)) return
      ball.x = width - ballRadius
      if (ball.dx > 0) this.#bounce(ball, 'dx', wallRestitution)
    }

    if (ball.y < ballRadius) {
      if (ball.dy < 0 && this.#tunnelThroughWall(ball, 'y', height - ballRadius)) return
      ball.y = ballRadius
      if (ball.dy < 0) this.#bounce(ball, 'dy', wallRestitution)
    } else if (ball.y > height - ballRadius) {
      if (ball.dy > 0 && this.#tunnelThroughWall(ball, 'y', ballRadius)) return
      ball.y = height - ballRadius
      if (ball.dy > 0) this.#bounce(ball, 'dy', wallRestitution)
    }
  }

  #bounce(ball, axis, restitution) {
    ball[axis] = -ball[axis] * restitution
    ball.sinceMeasured = 0 // the cushion "measured" the ball
  }

  /**
   * With some probability the ball passes through the cushion and reappears on the opposite
   * side (`target` is its new coordinate along `axis`), keeping its velocity.
   */
  #tunnelThroughWall(ball, axis, target) {
    if (!this.config.tunneling) return false
    const speed = Math.abs(axis === 'x' ? ball.dx : ball.dy)
    const probability = this.tunnelProbability(speed, this.config.ballRadius * 2)
    if (!(this.rng() < probability)) return false

    const from = { x: ball.x, y: ball.y }
    ball[axis] = target
    this.onEvent?.({ type: 'tunnel', kind: 'wall', from, to: { x: ball.x, y: ball.y } })
    return true
  }

  #inPocket(ball) {
    return this.table.pockets.some(
      (p) => Math.hypot(p.x - ball.x, p.y - ball.y) < this.table.pocketRadius,
    )
  }

  #overlaps(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y) < this.config.ballRadius * 2
  }

  /**
   * Elastic collision of two equal masses. The collision axis is tilted by a
   * random angle (the quantum deviation); the impulse still acts along a single
   * axis, so momentum and kinetic energy are conserved for restitution 1.
   */
  #collide(a, b) {
    const { ballRadius, restitution } = this.config
    let dx = b.x - a.x
    let dy = b.y - a.y
    let distance = Math.hypot(dx, dy)
    if (distance === 0) {
      dx = 1
      dy = 0
      distance = 1
    }

    const normal = { x: dx / distance, y: dy / distance }
    const approach = (n) => (b.dx - a.dx) * n.x + (b.dy - a.dy) * n.y
    const approaching = approach(normal) < 0

    // Quantum tunneling: the balls pass through each other, so they are not pushed apart.
    if (approaching && this.config.tunneling) {
      const probability = this.tunnelProbability(-approach(normal) / 2, ballRadius * 2)
      if (this.rng() < probability) {
        this.passing.add(pairKey(a, b))
        const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        this.onEvent?.({ type: 'tunnel', kind: 'ball', from: at, to: at })
        return
      }
    }

    // Push the balls apart so they no longer overlap.
    const overlap = ballRadius * 2 - distance
    const push = { x: (overlap * normal.x) / 2, y: (overlap * normal.y) / 2 }
    a.x -= push.x
    a.y -= push.y
    b.x += push.x
    b.y += push.y

    if (!approaching) return // already separating

    // The deviation depends on how hard this very collision is.
    const sigma = this.sigmaFor(-approach(normal))
    const { axis, tilted } = chooseCollisionAxis(normal, approach, sigma, this.rng)

    const impulse = (-(1 + restitution) * approach(axis)) / 2
    a.dx -= impulse * axis.x
    a.dy -= impulse * axis.y
    b.dx += impulse * axis.x
    b.dy += impulse * axis.y

    a.sinceMeasured = 0 // the hit collapses both wave packets
    b.sinceMeasured = 0
    this.onEvent?.({
      type: 'collision',
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      normalAngle: Math.atan2(normal.y, normal.x),
      axisAngle: Math.atan2(axis.y, axis.x),
      sigma,
      tilted,
    })
  }
}
