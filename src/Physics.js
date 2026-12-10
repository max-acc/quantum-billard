import { rotate, sampleDeviation } from './math.js'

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

/** Advances the simulation by one fixed step and reports pocketed balls. */
export class Physics {
  constructor(config, table, rng = Math.random) {
    this.config = config
    this.table = table
    this.rng = rng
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
          if (this.#overlaps(balls[i], balls[j])) this.#collide(balls[i], balls[j])
        }
      }
    }

    return pocketed
  }

  #bounceOffWalls(ball) {
    const { ballRadius, wallRestitution } = this.config
    const { width, height } = this.table

    if (ball.x < ballRadius) {
      ball.x = ballRadius
      if (ball.dx < 0) ball.dx = -ball.dx * wallRestitution
    } else if (ball.x > width - ballRadius) {
      ball.x = width - ballRadius
      if (ball.dx > 0) ball.dx = -ball.dx * wallRestitution
    }

    if (ball.y < ballRadius) {
      ball.y = ballRadius
      if (ball.dy < 0) ball.dy = -ball.dy * wallRestitution
    } else if (ball.y > height - ballRadius) {
      ball.y = height - ballRadius
      if (ball.dy > 0) ball.dy = -ball.dy * wallRestitution
    }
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

    // Push the balls apart so they no longer overlap.
    const overlap = ballRadius * 2 - distance
    const push = { x: (overlap * dx) / distance / 2, y: (overlap * dy) / distance / 2 }
    a.x -= push.x
    a.y -= push.y
    b.x += push.x
    b.y += push.y

    const normal = { x: dx / distance, y: dy / distance }
    const approach = (n) => (b.dx - a.dx) * n.x + (b.dy - a.dy) * n.y
    if (approach(normal) >= 0) return // already separating

    // The deviation depends on how hard this very collision is.
    const sigma = this.sigmaFor(-approach(normal))
    const { axis } = chooseCollisionAxis(normal, approach, sigma, this.rng)

    const impulse = (-(1 + restitution) * approach(axis)) / 2
    a.dx -= impulse * axis.x
    a.dy -= impulse * axis.y
    b.dx += impulse * axis.x
    b.dy += impulse * axis.y
  }
}
