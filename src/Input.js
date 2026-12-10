/** Tracks the cursor in table coordinates and turns clicks into shots. */
export class Input {
  constructor(canvas, renderer, game) {
    this.canvas = canvas
    this.renderer = renderer
    this.game = game
    this.cursor = null

    document.addEventListener('mousemove', (event) => this.#track(event))
    document.addEventListener('click', (event) => {
      if (isUi(event.target)) return
      this.#track(event)
      if (this.game.result) this.game.reset()
      else if (this.canAim) this.game.shoot(this.aim)
    })
    document.addEventListener('touchstart', (event) => this.#track(event.touches[0], event), {
      passive: true,
    })
    document.addEventListener('touchmove', (event) => this.#track(event.touches[0], event), {
      passive: true,
    })
  }

  get canAim() {
    return this.cursor !== null && this.game.canShoot
  }

  /** Vector from the white ball to the cursor in table coordinates. */
  get aim() {
    const { whiteBall } = this.game
    return { x: this.cursor.x - whiteBall.x, y: this.cursor.y - whiteBall.y }
  }

  /** Follows the pointer, but not while it is over the settings UI. */
  #track({ clientX, clientY, target }, event = null) {
    if (isUi(event?.target ?? target)) {
      this.cursor = null
      return
    }
    this.cursor = this.renderer.toTable(clientX, clientY)
  }
}

/** Elements marked with data-ui (the settings panel) must not aim or shoot. */
function isUi(target) {
  return target instanceof Element && target.closest('[data-ui]') !== null
}
