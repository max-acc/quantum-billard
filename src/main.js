import './style.css'
import { Game } from './Game.js'
import { MAX_WELLS } from './gravity.js'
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
const panel = new SettingsPanel(document.body, settings, {
  addAttractor: {
    run: () => input.setPlacing('attract'),
    isActive: () => input.placing === 'attract',
    isDisabled: () => game.wells.length >= MAX_WELLS,
  },
  addRepeller: {
    run: () => input.setPlacing('repel'),
    isActive: () => input.placing === 'repel',
    isDisabled: () => game.wells.length >= MAX_WELLS,
  },
  clearWells: { run: () => game.clearWells(), isDisabled: () => game.wells.length === 0 },
})
input.onPlacingChange = () => panel.refresh()
settings.subscribe(() => renderer.invalidate())

let last = performance.now()

function frame(now = performance.now()) {
  game.update(now - last)
  last = now
  renderer.setAim(
    input.canAim ? { aim: input.aim, power: game.previewShot(input.aim).power } : null,
  )
  renderer.setPlacing(
    input.placing && input.cursor
      ? { x: input.cursor.x, y: input.cursor.y, sign: input.placing === 'attract' ? 1 : -1 }
      : null,
  )
  renderer.draw()
  requestAnimationFrame(frame)
}

frame()
