import './style.css'
import { Game } from './Game.js'
import { Input } from './Input.js'
import { Renderer } from './Renderer.js'
import { Settings } from './settings/Settings.js'
import { SettingsPanel } from './ui/SettingsPanel.js'

const canvas = document.getElementById('billiardTable')

const overlay = document.getElementById('cueLayer')

const settings = new Settings()
const game = new Game(settings.values)
const renderer = new Renderer(canvas, overlay, game)
const input = new Input(canvas, renderer, game)
game.onEvent = (event) => renderer.addEffect(event)
new SettingsPanel(document.body, settings)
settings.subscribe(() => renderer.invalidate())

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
