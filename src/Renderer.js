import {
  IMPACT_FAN_MS,
  TUNNEL_RING_MS,
  cloudWidth,
  drawCloud,
  drawImpactFan,
  drawSpeedBand,
  drawTunnelRing,
  drawWell,
} from './effects.js'

const RAIL = 40 // wooden rail width around the playing surface, in table units

const PALETTE = {
  white: '#f2f2f2',
  black: '#111111',
  green: '#2e9e4f',
  orange: '#f08a24',
  lime: '#9bd62f',
  red: '#d6312f',
  blue: '#2f6fd6',
  yellow: '#f2cf2a',
}

export class Renderer {
  /** `overlay` is a full-window canvas on top of the table, so the cue is never clipped. */
  constructor(canvas, overlay, game) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.overlay = overlay
    this.overlayCtx = overlay.getContext('2d')
    this.game = game
    this.logicalWidth = game.table.width + RAIL * 2
    this.logicalHeight = game.table.height + RAIL * 2
    this.aimState = null
    this.placing = null // { x, y, sign }: preview of a well that is about to be placed
    this.effects = [] // short-lived animations: { type, born, duration, ... }

    new ResizeObserver(() => this.#resize()).observe(canvas)
    window.addEventListener('resize', () => this.#resize())
    this.#resize()
  }

  /** Converts page coordinates to table coordinates (origin = top-left of the felt). */
  toTable(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect()
    return {
      x: ((clientX - rect.left) / rect.width) * this.logicalWidth - RAIL,
      y: ((clientY - rect.top) / rect.height) * this.logicalHeight - RAIL,
    }
  }

  /** Starts the animation for a physics event, if its effect is switched on. */
  addEffect(event) {
    const { config } = this.game
    if (event.type === 'collision' && config.showImpactFan) {
      this.effects.push({ ...event, born: performance.now(), duration: IMPACT_FAN_MS })
    } else if (event.type === 'tunnel') {
      this.effects.push({ ...event, born: performance.now(), duration: TUNNEL_RING_MS })
    }
  }

  /** Forces a full repaint on the next draw (call after settings changed). */
  invalidate() {
    this.sceneKey = null
    this.cueKey = undefined
  }

  /** Sets (or clears with null) the preview of a well that follows the cursor. */
  setPlacing(placing) {
    this.placing = placing
  }

  /** Sets (or clears with null) the aiming overlay: { aim, power }. */
  setAim(aimState) {
    this.aimState = aimState
  }

  /** Repaints what changed since the last call; `force` repaints everything (after a resize). */
  draw(force = false) {
    const now = performance.now()
    this.effects = this.effects.filter((effect) => now - effect.born < effect.duration)

    const sceneKey = this.#sceneKey()
    // Animations repaint the table every frame until they are over.
    if (force || this.effects.length > 0 || !sameKey(sceneKey, this.sceneKey)) {
      this.sceneKey = sceneKey
      this.#drawScene(now)
    }
    this.#drawCue(force)
  }

  #sceneKey() {
    const { balls, result } = this.game
    const key = [result, this.aimState?.aim.x, this.aimState?.aim.y, this.aimState?.power]
    for (const ball of balls) key.push(ball.x, ball.y)
    for (const well of this.game.wells) key.push(well.x, well.y, well.sign)
    key.push(this.placing?.x, this.placing?.y, this.placing?.sign)
    return key
  }

  #drawScene(now = performance.now()) {
    const { ctx } = this
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0)
    ctx.clearRect(0, 0, this.logicalWidth, this.logicalHeight)

    this.#drawRails()
    ctx.save()
    ctx.translate(RAIL, RAIL)
    this.#drawFelt()
    this.#drawPockets()
    if (this.game.config.gravity) this.#drawWells()
    if (this.aimState && this.game.config.showAimSpread) this.#drawAimSpread()
    if (this.aimState && this.game.config.showAimLine) this.#drawAimLine()
    this.#drawBalls()
    this.#drawEffects(now)
    if (this.aimState) this.#drawPowerMeter()
    if (this.game.result) this.#drawResult()
    ctx.restore()
  }

  #resize() {
    const dpr = window.devicePixelRatio || 1
    const rect = this.canvas.getBoundingClientRect()
    this.canvas.width = Math.round(rect.width * dpr)
    this.canvas.height = Math.round(rect.height * dpr)
    this.scale = this.canvas.width / this.logicalWidth
    this.overlay.width = Math.round(window.innerWidth * dpr)
    this.overlay.height = Math.round(window.innerHeight * dpr)
    this.draw(true) // resizing clears the canvases, so repaint right away
  }

  #drawRails() {
    const { ctx, logicalWidth: w, logicalHeight: h } = this
    ctx.fillStyle = '#5a3a22'
    roundRect(ctx, 0, 0, w, h, 16)
    ctx.fill()
  }

  #drawFelt() {
    const { ctx } = this
    const { width, height, color } = this.game.table
    ctx.fillStyle = color
    ctx.fillRect(0, 0, width, height)
  }

  #drawPockets() {
    const { ctx } = this
    const { pockets, pocketRadius } = this.game.table
    ctx.fillStyle = '#000'
    for (const { x, y } of pockets) {
      ctx.beginPath()
      ctx.arc(x, y, pocketRadius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  #drawBalls() {
    const { ctx } = this
    const { config, balls } = this.game
    const r = config.ballRadius
    for (const ball of balls) {
      const color = PALETTE[ball.color] ?? ball.color
      const opacity = config.waveCloud
        ? drawCloud(ctx, ball, color, r, cloudWidth(ball, r, config.cloudSpread))
        : 1

      ctx.save()
      ctx.globalAlpha = opacity
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
      ctx.restore()
    }
  }

  #drawWells() {
    for (const well of this.game.wells) drawWell(this.ctx, well)
    if (this.placing) drawWell(this.ctx, this.placing, 0.55)
  }

  #drawEffects(now) {
    const { ctx } = this
    for (const effect of this.effects) {
      const age = (now - effect.born) / effect.duration
      if (effect.type === 'collision') drawImpactFan(ctx, effect, age)
      else drawTunnelRing(ctx, effect, age, this.game.config.ballRadius)
    }
  }

  #drawAimLine() {
    const { ctx } = this
    const { whiteBall, config, physics, wells } = this.game
    const { aim, power } = this.aimState
    const length = Math.hypot(aim.x, aim.y) || 1
    const dir = { x: -aim.x / length, y: -aim.y / length }
    const start = config.ballRadius + 4
    const end = start + 40 + power * 140

    ctx.save()
    ctx.setLineDash([4, 6])
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
    ctx.beginPath()
    if (config.gravity && wells.length > 0) {
      // The wells bend the path, so show the curve the ball would follow.
      const { dx, dy } = this.game.previewShot(aim)
      const path = physics.predictPath(whiteBall.x, whiteBall.y, dx, dy, end)
      path.forEach((point, i) =>
        i === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y),
      )
    } else {
      ctx.moveTo(whiteBall.x + dir.x * start, whiteBall.y + dir.y * start)
      ctx.lineTo(whiteBall.x + dir.x * end, whiteBall.y + dir.y * end)
    }
    ctx.stroke()
    ctx.restore()
  }

  /** Cone of directions the shot may take: 1 sigma (darker) and 2 sigma (lighter). */
  #drawAimSpread() {
    const { ctx } = this
    const { whiteBall, config } = this.game
    const { aim, power } = this.aimState
    const heading = Math.atan2(-aim.y, -aim.x)
    const radius = config.ballRadius + 44 + power * 140
    const { sigma, relativeSpeed } = this.game.shotUncertainty(power * config.maxVelocity)
    if (sigma <= 0) return

    for (const [spread, alpha] of [
      [2 * sigma, 0.1],
      [sigma, 0.18],
    ]) {
      ctx.beginPath()
      if (spread >= Math.PI) {
        ctx.arc(whiteBall.x, whiteBall.y, radius, 0, Math.PI * 2)
      } else {
        ctx.moveTo(whiteBall.x, whiteBall.y)
        ctx.arc(whiteBall.x, whiteBall.y, radius, heading - spread, heading + spread)
        ctx.closePath()
      }
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
      ctx.fill()
    }
    if (relativeSpeed > 0) drawSpeedBand(ctx, whiteBall, heading, sigma, radius, relativeSpeed)
  }

  #drawCue(force) {
    const { overlayCtx: ctx, overlay } = this

    // The overlay covers the whole window, so only touch it when the cue actually changed.
    const rect = this.aimState ? this.canvas.getBoundingClientRect() : null // skip layout reads while idle
    const { whiteBall } = this.game
    const cueKey = this.aimState
      ? [
          this.aimState.aim.x,
          this.aimState.aim.y,
          this.aimState.power,
          whiteBall.x,
          whiteBall.y,
          rect.left,
          rect.top,
          rect.width,
        ]
      : null
    if (!force && sameKey(cueKey, this.cueKey)) return
    this.cueKey = cueKey

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, overlay.width, overlay.height)
    if (!this.aimState) return

    const { config } = this.game
    const { aim, power } = this.aimState
    const length = Math.hypot(aim.x, aim.y) || 1
    const dir = { x: aim.x / length, y: aim.y / length } // cue sits behind the ball
    const gap = config.ballRadius + 6 + power * 220
    const cueLength = 200

    // Table coordinates -> page pixels (the overlay covers the whole window).
    const dpr = window.devicePixelRatio || 1
    const k = (rect.width / this.logicalWidth) * dpr
    const toPage = (distance) => ({
      x: rect.left * dpr + (RAIL + whiteBall.x + dir.x * distance) * k,
      y: rect.top * dpr + (RAIL + whiteBall.y + dir.y * distance) * k,
    })
    const tip = toPage(gap)
    const butt = toPage(gap + cueLength)

    ctx.strokeStyle = '#d9b77e'
    ctx.lineWidth = 6 * k
    ctx.lineCap = 'butt'
    ctx.beginPath()
    ctx.moveTo(tip.x, tip.y)
    ctx.lineTo(butt.x, butt.y)
    ctx.stroke()
  }

  #drawResult() {
    const { ctx } = this
    const { width, height } = this.game.table
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = '600 32px system-ui, sans-serif'
    ctx.fillText(this.game.result === 'won' ? 'You won' : 'You lost', width / 2, height / 2 - 6)
    ctx.font = '16px system-ui, sans-serif'
    ctx.fillText('Click to play again', width / 2, height / 2 + 24)
  }

  #drawPowerMeter() {
    const { ctx } = this
    const { whiteBall, config } = this.game
    const { power } = this.aimState
    const meterX = whiteBall.x - 24
    const meterY = whiteBall.y + config.ballRadius + 16
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
    roundRect(ctx, meterX, meterY, 48, 5, 2.5)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    roundRect(ctx, meterX, meterY, Math.max(5, 48 * power), 5, 2.5)
    ctx.fill()
  }
}

function sameKey(a, b) {
  if (a === null || b === null || b === undefined) return a === b
  return a.length === b.length && a.every((value, i) => value === b[i])
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}
