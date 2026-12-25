import { Activity, X } from 'lucide'
import {
  Controller,
  roles,
  label,
  isAxis,
  continuous,
  type Role,
  type Source,
  type Mode,
} from './controller.ts'
import { el, icon } from './ui.ts'

export function installDrawer(input: Controller, notice: (text: string) => void) {
  const mapping = el('mapping'),
    help = el('help')
  let role: Role = 'rate'
  const select = (id: string) => el<HTMLSelectElement>(id)
  const close = () => {
    input.listen()
    mapping.hidden = help.hidden = true
    el('guide').setAttribute('aria-expanded', 'false')
    el('connect').setAttribute('aria-expanded', 'false')
  }
  function toggle(id: string, button: string) {
    const open = el(id).hidden
    close()
    if (open) {
      if (id === 'mapping') draw()
      el(id).hidden = false
      el(button).setAttribute('aria-expanded', 'true')
    }
  }
  el('connect').onclick = () => toggle('mapping', 'connect')
  el('guide').onclick = () => toggle('help', 'guide')
  help.querySelector('button')!.onclick = close
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close()
  })
  const fmt = (v: number) => v.toFixed(2)
  function editor() {
    const b = input.map[role]
    const src = b?.src
    select('source').value = src ?? ''
    const control = el('fine')
    control.hidden = !b
    if (!b) return
    const slider = (key: 'dead' | 'expo', title: string, max: number) =>
      `<label>${title} <output id="${key}-out"></output><input type="range" id="${key}" value="${Math.round(b[key] * 100)}" min="0" max="${max}"></label>`
    control.innerHTML = `<div class="trim"><button id="invert" aria-pressed="${b.invert}">Invert</button>
      ${continuous.includes(role) ? slider('dead', 'Deadzone', 38) + slider('expo', 'Expo', 95) : `<label>Response<select id="kind"><option value="switch">Position</option><option value="toggle">Press</option><option value="hold">Hold</option></select></label>`}
      </div><div class="cal"><span id="limits"></span><button id="center" title="Hold at neutral and click">Set center</button><button id="range" title="Move through both limits before applying">Use range</button><button id="reset-range">Reset</button></div>`
    el('invert').onclick = () => {
      b.invert = !b.invert
      input.save()
      input.last = {}
      editor()
    }
    if (el('kind')) {
      select('kind').value = b.kind
      select('kind').onchange = () => {
        b.kind = select('kind').value as typeof b.kind
        input.save()
        input.listen()
      }
    } else
      for (const k of ['dead', 'expo'] as const) {
        const slider = el<HTMLInputElement>(k)
        const render = () => {
          el(k + '-out').textContent = slider.value + '%'
          slider.style.setProperty('--amount', (Number(slider.value) / Number(slider.max)) * 100 + '%')
        }
        render()
        slider.oninput = () => {
          b[k] = Number(slider.value) / 100
          render()
          input.save()
        }
      }
    function set(min: number, center: number, max: number) {
      if (!b) return
      b.min = min
      b.center = center
      b.max = max
      input.listen()
      input.save()
      notice('Saved ' + label(b.src) + ' · ' + [min, center, max].map(fmt).join(' / '))
    }
    el('center').onclick = () => {
      const range = input.ranges[b.src],
        n = input.device?.raw[b.src]
      if (!range || n === undefined) return
      if (n <= b.min || n >= b.max) return notice('Move away from the end stop to set center.')
      range.center = n
      set(b.min, n, b.max)
    }
    el('range').onclick = () => {
      const range = input.ranges[b.src]
      if (!range || range.max - range.min < 0.18) return notice('Sweep the full travel first.')
      const { min, center, max } = range
      set(min, center <= min + 0.06 || center >= max - 0.06 ? (max + min) / 2 : center, max)
    }
    el('reset-range').onclick = () => {
      delete input.ranges[b.src]
      if (isAxis(b.src)) set(-1, 0, 1)
      else set(0, 0.5, 1)
    }
  }
  function draw() {
    const d = input.device
    mapping.innerHTML = `<div class="drawer-title"><h2>${icon(Activity)} Controller telemetry</h2>
      <button id="hid" title="Read a USB joystick directly if browser gamepad channels are missing">Connect HID</button>
      <button id="close-input" aria-label="Close mapping">${icon(X)}</button></div>`
    el('close-input').onclick = close
    const hid = el('hid')
    hid.hidden = !navigator.hid
    if (input.direct.device) hid.textContent = 'Disconnect HID'
    hid.onclick = async () => {
      if (input.direct.device) input.direct.close()
      else
        try {
          await input.direct.choose()
          if (input.direct.device) {
            input.selected = -1
            draw()
          }
        } catch (e) {
          notice((e as Error).message)
        }
    }
    if (!d) {
      mapping.insertAdjacentHTML(
        'beforeend',
        `<div class="empty"><p>${input.blocked || !navigator.getGamepads ? 'Gamepad input unavailable. Open in a supported browser over HTTPS or localhost.' : 'Connect a USB radio in joystick mode, or press a gamepad button.'}</p>
      <p>Move a stick or flip a switch to reveal its channels. Keyboard and touch stay active.</p></div>`,
      )
      return
    }
    const sources = Object.keys(d.raw) as Source[]
    mapping.insertAdjacentHTML(
      'beforeend',
      `<div class="device">
      <select id="device" aria-label="Active controller"></select>
      <select id="mode" aria-label="Input mode"><option value="radio">FPV radio</option><option value="pad">Gamepad</option></select>
      <span>${d.axes} axes · ${d.buttons} buttons</span><button id="default">Auto map</button>
    </div>
    <div class="mapper"><div id="channels">${sources.map((src) => `<div><span>${label(src)}</span><i><b id="bar-${src}"></b></i><output id="val-${src}"></output><small id="role-${src}"></small></div>`).join('')}</div>
      <div class="settings"><div class="binding">
        <select id="role" aria-label="Musical role">${Object.entries(roles)
          .map(([key, text]) => `<option value="${key}">${text}</option>`)
          .join('')}</select>
        <select id="source" aria-label="Bound channel"><option value="">Unbound</option>${sources.map((src) => `<option value="${src}">${label(src)}</option>`).join('')}</select>
        <button id="learn" aria-pressed="false">Wiggle to bind</button></div>
        <div id="fine"></div>
        <p id="hint">Select a role, click Wiggle to bind, then move one control. Occupied inputs swap assignments.</p>
      </div></div>`,
    )
    const devices = select('device')
    input.devices.forEach((f) => devices.add(new Option(f.id, String(f.index))))
    devices.value = String(d.index)
    devices.onchange = () => {
      input.selected = Number(devices.value)
    }
    select('mode').value = input.mode
    select('mode').onchange = () => input.connect(select('mode').value as Mode, true)
    el('default').onclick = () => input.connect(input.mode, true)
    function listening() {
      const learn = !!input.learn
      el('learn').setAttribute('aria-pressed', String(learn))
      el('learn').textContent = learn ? 'Cancel' : 'Wiggle to bind'
      el('hint').textContent = learn
        ? 'Listening for ' + roles[role] + '… Move a stick or flip a switch.'
        : 'Sweep both limits, then use the detected range. Set center at neutral. Bindings save per device.'
    }
    el('learn').onclick = () => {
      input.listen(input.learn ? undefined : role)
      listening()
    }
    select('role').value = role
    select('role').onchange = () => {
      role = select('role').value as Role
      input.listen()
      listening()
      editor()
    }
    select('source').onchange = () => input.assign(role, (select('source').value as Source) || undefined)
    for (const [r, b] of Object.entries(input.map)) el('role-' + b.src).textContent = roles[r as Role]
    editor()
  }
  input.onChange = () => {
    const d = input.device
    el('input-status').textContent = d ? (input.mode === 'pad' ? 'Gamepad' : 'FPV radio') : 'Controller'
    el('connect').classList.toggle('linked', !!d)
    el('signal').querySelector('b')!.textContent = d
      ? `${input.mode === 'pad' ? 'Gamepad' : 'FPV radio'} · ${d.axes} AX / ${d.buttons} BT`
      : 'Local input'
    el('leftLabel').textContent = d && input.mode === 'radio' ? 'Throttle' : 'Energy'
    if (!mapping.hidden) draw()
  }
  input.onBind = (r) => {
    draw()
    const b = input.map[r]
    el('hint').textContent =
      roles[r] + (b ? ' bound to ' + label(b.src) + '. Sweep both limits to set the range.' : ' unbound.')
  }
  return () => {
    if (mapping.hidden || !input.device) return
    for (const [src, n] of Object.entries(input.device.raw)) {
      if (n === undefined) continue
      const ratio = src[0] === 'a' ? (n + 1) / 2 : n
      el('bar-' + src).style.width = ratio * 100 + '%'
      el('val-' + src).textContent = fmt(n)
    }
    const b = input.map[role],
      range = b && input.ranges[b.src]
    if (range)
      el('limits').textContent =
        'Min ' + fmt(range.min) + ' · Mid ' + fmt(range.center) + ' · Max ' + fmt(range.max)
  }
}
