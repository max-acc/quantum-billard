/**
 * Side panel that slides in from the right. Everything in it is generated from the
 * settings schema; the panel only shows and edits `settings`, it knows no setting by name.
 */
export class SettingsPanel {
  /**
   * `actions` maps the id of a schema 'action' item to { run, isActive?, isDisabled? };
   * call `refresh()` when the result of isActive/isDisabled may have changed.
   */
  constructor(parent, settings, actions = {}) {
    this.settings = settings
    this.actions = actions
    this.controls = new Map() // key -> { item, input, output, row }
    this.buttons = new Map() // action id -> { item, button }

    this.toggle = el('button', 'settings-toggle', 'Settings')
    this.toggle.type = 'button'
    this.toggle.dataset.ui = ''
    this.toggle.setAttribute('aria-controls', 'settings-panel')

    this.panel = el('aside', 'settings')
    this.panel.id = 'settings-panel'
    this.panel.dataset.ui = ''
    this.panel.setAttribute('aria-label', 'Settings')

    this.panel.append(el('h2', 'settings-title', 'Settings'))
    for (const group of settings.schema) this.panel.append(this.#buildGroup(group))

    this.reset = el('button', 'settings-reset', 'Reset to defaults')
    this.reset.type = 'button'
    this.reset.addEventListener('click', () => settings.reset())
    this.panel.append(this.reset)

    parent.append(this.toggle, this.panel)

    this.toggle.addEventListener('click', () => this.setOpen(!this.open))
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.open) this.setOpen(false)
    })
    settings.subscribe(() => this.refresh())

    this.setOpen(false)
    this.refresh()
  }

  setOpen(open) {
    this.open = open
    this.panel.classList.toggle('open', open)
    document.body.classList.toggle('settings-open', open)
    this.panel.inert = !open
    this.panel.setAttribute('aria-hidden', String(!open))
    this.toggle.setAttribute('aria-expanded', String(open))
    this.toggle.textContent = open ? 'Close' : 'Settings'
  }

  /** Brings every control in line with the settings (after a reset, a load or a dependency change). */
  refresh() {
    for (const { item, input, output, row } of this.controls.values()) {
      const value = this.settings.get(item.key)
      if (item.type === 'toggle') input.checked = value
      else {
        input.value = String(value)
        output.textContent = formatValue(item, value)
      }
      const disabled = item.dependsOn ? !this.settings.get(item.dependsOn) : false
      input.disabled = disabled
      row.classList.toggle('disabled', disabled)
    }
    for (const { item, button } of this.buttons.values()) {
      const handler = this.actions[item.id]
      const off = item.dependsOn ? !this.settings.get(item.dependsOn) : false
      button.disabled = off || !handler || Boolean(handler.isDisabled?.())
      if (handler?.isActive) button.setAttribute('aria-pressed', String(handler.isActive()))
    }
    this.reset.disabled = this.settings.isDefault()
  }

  #buildGroup(group) {
    const section = el('section', 'settings-group')
    section.append(el('h3', '', group.label))
    for (const item of group.items) section.append(this.#buildRow(item))
    return section
  }

  #buildAction(item) {
    const button = el('button', 'setting-action', item.label)
    button.type = 'button'
    button.addEventListener('click', () => {
      this.actions[item.id]?.run()
      this.refresh()
    })
    this.buttons.set(item.id, { item, button })
    return button
  }

  #buildRow(item) {
    if (item.type === 'action') return this.#buildAction(item)
    const row = el('div', `setting setting-${item.type}`)
    const id = `setting-${item.key}`
    const label = el('label', 'setting-label', item.label)
    label.htmlFor = id

    const input = el('input')
    input.id = id
    let output = null

    if (item.type === 'toggle') {
      input.type = 'checkbox'
      input.addEventListener('change', () => this.settings.set(item.key, input.checked))
      row.append(input, label)
    } else {
      input.type = 'range'
      input.min = item.min
      input.max = item.max
      input.step = item.step
      output = el('output', 'setting-value')
      output.htmlFor = id
      input.addEventListener('input', () => this.settings.set(item.key, Number(input.value)))
      row.append(label, output, input)
    }

    if (item.hint) {
      const hint = el('p', 'setting-hint', item.hint)
      hint.id = `${id}-hint`
      input.setAttribute('aria-describedby', hint.id)
      row.append(hint)
    }

    this.controls.set(item.key, { item, input, output, row })
    return row
  }
}

function formatValue(item, value) {
  if (item.format) return item.format(value)
  const decimals = (String(item.step).split('.')[1] ?? '').length
  return value.toFixed(decimals)
}

function el(tag, className = '', text = '') {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}
