import { rotate, sampleDeviation } from './math.js'

/** Advances the simulation by one fixed step and reports pocketed balls. */
export class Physics {
  constructor(config, table, rng = Math.random) {
    this.config = config
    this.table = table
    this.rng = rng
    // Width of the angular deviation of collisions; updated on every shot.
    this.sigma = config.defaultSigma
  }

  /** @returns {Ball[]} balls that fell into a pocket during this step */
  step(balls) {
    const { friction, stopThreshold, ballRadius } = this.config

    for (const ball of balls) {
      ball.dx *= friction
      ball.dy *= friction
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

    let axis = rotate(normal.x, normal.y, sampleDeviation(this.sigma, this.rng))
    if (approach(axis) >= 0) axis = normal // a tilt must never turn the hit into a miss

    const impulse = (-(1 + restitution) * approach(axis)) / 2
    a.dx -= impulse * axis.x
    a.dy -= impulse * axis.y
    b.dx += impulse * axis.x
    b.dy += impulse * axis.y
  }
}
