/** Tracks the cursor in table coordinates and turns clicks into shots. */
export class Input {
  constructor(canvas, renderer, game) {
    this.canvas = canvas
    this.renderer = renderer
    this.game = game
    this.cursor = null
    /** 'attract' | 'repel' while the next click places a gravity well, else null. */
    this.placing = null
    this.onPlacingChange = null

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.setPlacing(null)
    })
    document.addEventListener('contextmenu', (event) => {
      if (isUi(event.target) || !game.config.gravity) return
      const at = renderer.toTable(event.clientX, event.clientY)
      const well = game.wellAt(at.x, at.y)
      if (!well) return
      event.preventDefault()
      game.removeWell(well)
    })
    document.addEventListener('mousemove', (event) => this.#track(event))
    document.addEventListener('click', (event) => {
      if (isUi(event.target)) return
      this.#track(event)
      if (this.placing) this.#placeWell()
      else if (this.game.result) this.game.reset()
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
    return this.cursor !== null && this.placing === null && this.game.canShoot
  }

  /** Starts (or, with the same kind again, cancels) placing a well with the next click. */
  setPlacing(kind) {
    const next = kind === this.placing ? null : kind
    if (next === this.placing) return
    this.placing = next
    this.onPlacingChange?.()
  }

  #placeWell() {
    if (this.cursor)
      this.game.addWell(this.cursor.x, this.cursor.y, this.placing === 'attract' ? 1 : -1)
    this.placing = null
    this.onPlacingChange?.()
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
