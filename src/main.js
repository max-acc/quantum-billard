import './style.css'
import { Game } from './Game.js'
import { Input } from './Input.js'
import { Renderer } from './Renderer.js'

const canvas = document.getElementById('billiardTable')

const overlay = document.getElementById('cueLayer')

const game = new Game()
const renderer = new Renderer(canvas, overlay, game)
const input = new Input(canvas, renderer, game)

let last = performance.now()

function frame(now = performance.now()) {
  game.update(now - last)
  last = now
  renderer.setAim(
    input.canAim ? { aim: input.aim, power: game.previewShot(input.aim).power } : null,
  )
  renderer.draw()
  requestAnimationFrame(frame)
}

frame()
