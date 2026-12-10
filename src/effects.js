import { standardNormal } from './math.js'
import { WELL_SOFTENING } from './gravity.js'
import { packetSpread } from './quantum.js'

// Drawing helpers for the quantum effects. Everything is flat colours, no gradients.

export const IMPACT_FAN_MS = 1100
export const TUNNEL_RING_MS = 650

const FAN_RADIUS = 46

/**
 * Impact deviation at a hit: the classic direction (dashed), the direction actually used
 * (solid) and the cone of one sigma the angle was drawn from. `age` is 0..1.
 */
export function drawImpactFan(ctx, effect, age) {
  const { x, y, normalAngle, axisAngle, sigma } = effect
  ctx.save()
  ctx.globalAlpha = 1 - age
  ctx.translate(x, y)

  for (const turn of [0, Math.PI]) {
    if (sigma > 0) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      if (sigma >= Math.PI) ctx.arc(0, 0, FAN_RADIUS, 0, Math.PI * 2)
      else ctx.arc(0, 0, FAN_RADIUS, normalAngle + turn - sigma, normalAngle + turn + sigma)
      ctx.closePath()
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'
      ctx.fill()
    }

    ctx.setLineDash([3, 4])
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
    line(ctx, normalAngle + turn, FAN_RADIUS)

    ctx.setLineDash([])
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#ffd166'
    line(ctx, axisAngle + turn, FAN_RADIUS * 1.15)
  }
  ctx.restore()
}

/** Ring that spreads from the place a ball disappeared and the one it came out at. */
export function drawTunnelRing(ctx, effect, age, ballRadius) {
  ctx.save()
  ctx.globalAlpha = 1 - age
  ctx.strokeStyle = '#7cc7ff'
  ctx.lineWidth = 2.5
  const radius = ballRadius * (1 + 2.2 * age)
  for (const point of [effect.from, effect.to]) {
    ctx.beginPath()
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

// Fixed Gaussian offsets, so the cloud of a ball does not flicker from frame to frame.
const CLOUD_POINTS = (() => {
  let seed = 12345
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  return Array.from({ length: 30 }, () => [standardNormal(rng), standardNormal(rng)])
})()

const CLOUD_SIGMA0 = 1.5 // width of a freshly measured ball, in table units
const CLOUD_TAU = 15 // steps over which the width doubles

/** Width of the probability cloud of a ball (0 when it is sharp). */
export function cloudWidth(ball, ballRadius, spreadRate) {
  if (ball.sinceMeasured <= 0) return 0
  return packetSpread(ball.sinceMeasured * spreadRate, CLOUD_SIGMA0, CLOUD_TAU, ballRadius * 2.5)
}

/** Draws the cloud around a ball; returns how opaque the sharp ball itself should be. */
export function drawCloud(ctx, ball, color, ballRadius, width) {
  if (width < 2) return 1
  ctx.save()
  ctx.fillStyle = color
  ctx.globalAlpha = 0.11
  for (const [nx, ny] of CLOUD_POINTS) {
    ctx.beginPath()
    ctx.arc(ball.x + nx * width, ball.y + ny * width, ballRadius * 0.75, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  return Math.max(0.45, 1 - width / (ballRadius * 3.5))
}

/**
 * Band of speeds a Heisenberg shot can have inside the 1 sigma cone:
 * radii radius * (1 -/+ relativeSpeed) between heading -/+ sigma.
 */
export function drawSpeedBand(ctx, origin, heading, sigma, radius, relativeSpeed) {
  const inner = radius * (1 - relativeSpeed)
  const outer = radius * (1 + relativeSpeed)
  const spread = Math.min(sigma, Math.PI)
  ctx.beginPath()
  ctx.arc(origin.x, origin.y, outer, heading - spread, heading + spread)
  ctx.arc(origin.x, origin.y, inner, heading + spread, heading - spread, true)
  ctx.closePath()
  ctx.fillStyle = 'rgba(255, 209, 102, 0.32)'
  ctx.fill()
}

function line(ctx, angle, length) {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length)
  ctx.stroke()
}

const WELL_COLORS = { attract: '#a78bfa', repel: '#fb923c' }

/** A gravity well: a dot, a ring at its softening radius and faint field rings (dashed = repels). */
export function drawWell(ctx, well, alpha = 1) {
  const color = well.sign > 0 ? WELL_COLORS.attract : WELL_COLORS.repel
  ctx.save()
  ctx.globalAlpha = alpha

  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)'
  for (const factor of [2.4, 3.6, 4.8]) {
    ctx.beginPath()
    ctx.arc(well.x, well.y, WELL_SOFTENING * factor, 0, Math.PI * 2)
    ctx.stroke()
  }

  ctx.lineWidth = 2
  ctx.strokeStyle = color
  ctx.setLineDash(well.sign > 0 ? [] : [4, 4])
  ctx.beginPath()
  ctx.arc(well.x, well.y, WELL_SOFTENING, 0, Math.PI * 2)
  ctx.stroke()

  ctx.setLineDash([])
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(well.x, well.y, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
