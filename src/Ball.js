let nextId = 1

export class Ball {
  constructor({ x, y, color }) {
    this.id = nextId++
    this.x = x
    this.y = y
    this.dx = 0
    this.dy = 0
    this.color = color
    // Fixed steps since the ball was last "measured" (shot, hit something, at rest).
    this.sinceMeasured = 0
  }

  get isWhite() {
    return this.color === 'white'
  }

  get isBlack() {
    return this.color === 'black'
  }

  get isMoving() {
    return this.dx !== 0 || this.dy !== 0
  }

  stop() {
    this.dx = 0
    this.dy = 0
  }
}
