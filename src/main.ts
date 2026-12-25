import './style.css'
import { Play, Square, Minimize, Maximize } from 'lucide'
import { AudioRack } from './audio.ts'
import { Controller, held, type Role } from './controller.ts'
import { installDrawer } from './drawer.ts'
import { clamp, defaults, fx, kits, silent, voice, type Effect } from './music.ts'
import { Core, Scope } from './scopes.ts'
import { el, icon, render, selectors, type SelectName } from './ui.ts'

render()
const audio = new AudioRack(),
  input = new Controller(),
  s = defaults()
const left = new Scope(true),
  right = new Scope(false),
  core = new Core()
const active = new Set<Effect>()
const steps = Array.from(document.querySelectorAll('#steps i')),
  leds = Array.from(document.querySelectorAll('#hits span'))
let kit = 0,
  meter = { ...silent },
  lastNotice = 0,
  peak = 0,
  clip = 0,
  impact = 0
let dim = matchMedia('(prefers-reduced-motion: reduce)').matches
const hits = [0, 0, 0],
  taps: number[] = []
const now = () => performance.now() / 1000
const toggle = (id: string, on: boolean) => el(id).setAttribute('aria-pressed', String(on))
function notice(text: string) {
  el('notice').hidden = false
  el('notice').textContent = text
  lastNotice = now()
}
audio.onError = (text) => {
  notice(text)
  if (s.armed) arm(false)
}
const drawMapping = installDrawer(input, notice)
function update() {
  audio.update(s)
  const sound = voice(s)
  el('leftX').textContent = sound.note
  el('leftHz').textContent = sound.hz.toFixed(1) + ' Hz'
  el('rightX').textContent = sound.division
  el('rightHz').textContent = s.sync ? sound.speed.toFixed(1) + ' Hz' : 'Free'
  el('leftY').textContent = Math.round(s.energy * 100) + '%'
  el('rightY').textContent = Math.round(s.filth * 100) + '%'
  el('bpm').textContent = String(s.bpm)
  el('tempo').style.setProperty('--p', String((s.bpm - 80) / 120))
  el('volume').style.setProperty('--p', String(s.volume))
  el('tempo').setAttribute('aria-valuenow', String(s.bpm))
  el('volume').setAttribute('aria-valuenow', String(Math.round(s.volume * 100)))
  for (const id of ['lock', 'sync'] as const) el(id).setAttribute('aria-checked', String(s[id]))
  for (const key of Object.keys(selectors) as SelectName[]) {
    const control = el<HTMLSelectElement>(key)
    const value = String(key === 'kit' ? kit : s[key])
    if (control.value !== value) {
      control.value = value
      if (!dim)
        control.animate([{ borderColor: '#ffbb54', transform: 'translateY(1px)' }, { transform: 'none' }], {
          duration: 230,
        })
    }
  }
  document.body.classList.toggle('playing', s.armed)
  toggle('arm', s.armed)
  const btn = el('arm')
  if (btn.dataset.on !== String(s.armed)) {
    btn.dataset.on = String(s.armed)
    btn.querySelector('svg')!.outerHTML = icon(s.armed ? Square : Play, 18)
    btn.querySelector('span')!.textContent = s.armed ? 'Disarm' : 'Arm beat'
  }
}
function arm(on: boolean) {
  if (on) {
    audio.unlock()
    if (audio.failed) return
  } else {
    for (const name of active) el(name).classList.remove('hit')
    active.clear()
    meter = { ...silent }
  }
  s.armed = on
  update()
}
function choose(key: SelectName, index: number) {
  if (key === 'kit') {
    kit = index
    const { name: _, ...values } = kits[index]
    Object.assign(s, values)
  } else s[key] = index
  update()
}
function effect(name: Effect, on: boolean) {
  if (on) {
    if (active.has(name)) return
    if (!audio.ready) audio.unlock()
    if (held.includes(name) && !s.armed) arm(true)
    active.add(name)
    if (name === 'impact') impact = now()
    el(name).classList.add('hit')
    audio.update(s)
  } else {
    if (!active.delete(name)) return
    if (held.includes(name)) el(name).classList.remove('hit')
    else
      setTimeout(() => {
        if (!active.has(name)) el(name).classList.remove('hit')
      }, 130)
    if (name === 'riser') s.groove = 1
  }
  audio.send({ effect: name, on })
}
function release() {
  for (const f of active) effect(f, false)
  if (s.bend !== 0) {
    s.bend = 0
    update()
  }
}
function tap() {
  const t = now()
  if (t - (taps.at(-1) ?? 0) > 0.98) taps.length = 0
  taps.push(t)
  if (taps.length > 6) taps.shift()
  if (taps.length > 1) {
    s.bpm = clamp(Math.round(((taps.length - 1) * 60) / (t - taps[0])), 80, 200)
    update()
  }
  el('tap').classList.add('hit')
  setTimeout(() => el('tap').classList.remove('hit'), 100)
}
audio.onMeter = (m) => {
  meter = m
  const t = now()
  peak = Math.max(peak, m.peak)
  if (m.limiting) clip = t
  hits.forEach((_, i) => {
    if (m.hits & (1 << i)) hits[i] = t
  })
  if (m.dropped && s.armed) {
    active.delete('riser')
    el('riser').classList.remove('hit')
    impact = t
    s.groove = 1
    update()
  }
}
function unlock() {
  if (!audio.ready) {
    audio.unlock()
    audio.update(s)
  }
}
document.addEventListener('pointerdown', unlock, { capture: true })
el('arm').onclick = () => arm(!s.armed)
el('tap').onclick = tap
for (const key of Object.keys(selectors) as SelectName[]) {
  const node = el<HTMLSelectElement>(key)
  node.onchange = () => {
    choose(key, Number(node.value))
    node.blur()
  }
}
for (const key of ['lock', 'sync'] as const)
  el(key).onclick = () => {
    s[key] = !s[key]
    update()
  }
toggle('dim', dim)
el('dim').onclick = () => {
  dim = !dim
  toggle('dim', dim)
  document.body.classList.toggle('dim', dim)
}
if (!document.fullscreenEnabled) el('full').hidden = true
el('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notice('Fullscreen is unavailable in this window.')
  }
}
document.onfullscreenchange = () => {
  el('full').innerHTML = icon(document.fullscreenElement ? Minimize : Maximize)
  el('full').setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen')
}

function pointer(
  node: HTMLElement,
  start: (e: PointerEvent) => void,
  move?: (e: PointerEvent) => void,
  end?: () => void,
) {
  let id = -1
  node.addEventListener('pointerdown', (e) => {
    if (id !== -1 || e.button !== 0) return
    e.preventDefault()
    node.setPointerCapture(e.pointerId)
    id = e.pointerId
    start(e)
  })
  node.onpointermove = (e) => {
    if (e.pointerId === id) move?.(e)
  }
  node.onlostpointercapture = (e) => {
    if (e.pointerId === id) {
      id = -1
      end?.()
    }
  }
}
for (const g of [left, right]) {
  const drag = (e: PointerEvent) => {
    const [x, y] = g.point(e)
    if (g === left) {
      s.pitch = x
      s.energy = y
    } else {
      s.rate = x
      s.filth = y
    }
    update()
  }
  pointer(
    g.canvas,
    (e) => {
      drag(e)
      if (!s.armed) arm(true)
    },
    drag,
  )
}
for (const f of fx) {
  const pad = el(f)
  pointer(
    pad,
    () => effect(f, true),
    undefined,
    () => effect(f, false),
  )
  pad.onclick = (e) => {
    if (!e.detail) {
      effect(f, true)
      setTimeout(() => effect(f, false), held.includes(f) ? 480 : 130)
    }
  }
  pad.oncontextmenu = (e) => e.preventDefault()
}
for (const id of ['volume', 'tempo'] as const) {
  const knob = el(id),
    bpm = id === 'tempo'
  const value = () => (bpm ? s.bpm : s.volume * 100)
  function set(n: number) {
    if (bpm) s.bpm = clamp(Math.round(n), 80, 200)
    else s.volume = clamp(n / 100)
    knob.title = bpm ? s.bpm + ' BPM' : Math.round(s.volume * 100) + '% volume'
    update()
  }
  let x = 0,
    y = 0,
    v = 0
  for (const target of bpm ? [knob, el('bpm')] : [knob]) {
    pointer(
      target,
      (e) => {
        x = e.clientX
        y = e.clientY
        v = value()
      },
      (e) => set(v + (y - e.clientY + e.clientX - x) * (e.shiftKey ? 0.11 : 0.7)),
    )
  }
  knob.onwheel = (e) => {
    e.preventDefault()
    set(value() - Math.sign(e.deltaY))
  }
  knob.ondblclick = () => set(bpm ? 140 : 76)
  knob.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    e.stopPropagation()
    set(value() + (e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : -1))
  }
}
const movement: Record<string, ['pitch' | 'energy' | 'rate' | 'filth', number]> = {
  KeyA: ['pitch', -1],
  KeyD: ['pitch', 1],
  KeyS: ['energy', -1],
  KeyW: ['energy', 1],
  ArrowLeft: ['rate', -1],
  ArrowRight: ['rate', 1],
  ArrowDown: ['filth', -1],
  ArrowUp: ['filth', 1],
}
function nudge(code: string) {
  const [k, dir] = movement[code]
  const zones = k === 'pitch' && s.lock ? 9 : k === 'rate' && s.sync ? 6 : 0
  s[k] = zones
    ? (clamp(Math.floor(s[k] * zones) + dir, 0, zones - 1) + 0.5) / zones
    : clamp(s[k] + dir * 0.04)
  if (!s.armed) arm(true)
  else update()
}
const digit = (code: string) => (/^Digit[1-6]$/.test(code) ? fx[Number(code.at(-1)) - 1] : undefined)
document.addEventListener('keydown', (e) => {
  if (
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.target instanceof HTMLSelectElement ||
    e.target instanceof HTMLInputElement
  )
    return
  const { code } = e
  const pad = digit(code)
  if (!(code in movement || code === 'Space' || code === 'KeyT' || pad)) return
  e.preventDefault()
  if (!e.repeat) unlock()
  if (code in movement) nudge(code)
  else if (!e.repeat) {
    if (pad) effect(pad, true)
    else if (code === 'Space') arm(!s.armed)
    else tap()
  }
})
document.addEventListener('keyup', (e) => {
  const f = digit(e.code)
  if (f) effect(f, false)
})
window.addEventListener('blur', release)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) arm(false)
})
window.addEventListener('pagehide', () => {
  arm(false)
  input.direct.close()
})
input.onRelease = release
input.onAction = (role: Role, n, kind) => {
  const on = n > 0.5
  if (role === 'pitch' || role === 'volume' || role === 'energy' || role === 'filth' || role === 'rate')
    s[role] = n
  else if (role === 'bend') s.bend = (n - 0.5) * 2
  else if (role === 'tempo') s.bpm = 80 + Math.round(n * 120)
  else if (role === 'sync' || role === 'lock') s[role] = kind === 'toggle' ? !s[role] : on
  else if (role === 'arm' || fx.includes(role as Effect)) {
    if (!audio.ready) {
      notice('Tap Arm beat once to enable controller audio.')
      return
    }
    if (role === 'arm') arm(kind === 'toggle' ? !s.armed : on)
    else {
      const f = role as Effect
      effect(f, on)
      if (kind === 'toggle' && on) setTimeout(() => effect(f, false), 130)
    }
    return
  } else {
    if (!on && kind !== 'switch') return
    const id = role === 'prevPatch' ? 'patch' : role === 'prevGroove' ? 'groove' : (role as SelectName)
    const nChoices = selectors[id].names.length,
      current = id === 'kit' ? kit : s[id]
    const delta = role === id ? 1 : -1
    choose(id, kind === 'switch' ? Math.round(n * (nChoices - 1)) : (current + nChoices + delta) % nChoices)
    return
  }
  update()
}

const decay = (t: number, hit: number, speed: number) => (hit ? clamp(1 - (t - hit) * speed) : 0)
document.body.classList.toggle('dim', dim)
let lastDraw = 0,
  channelDraw = 0
function frame(ms: number) {
  requestAnimationFrame(frame)
  const t = ms / 1000
  input.poll()
  if (t - channelDraw > 0.05) {
    drawMapping()
    channelDraw = t
  }
  if (t - lastDraw < (dim ? 1 / 25 : s.armed ? 1 / 90 : 1 / 35)) return
  const dt = t - lastDraw
  lastDraw = t
  if (!el('notice').hidden && t - lastNotice > 4) el('notice').hidden = true
  const phase = meter.step
  steps.forEach((step, i) => {
    step.classList.toggle('active', s.armed && i === phase)
    step.classList.toggle('past', s.armed && i < phase)
  })
  el('bar').textContent = '0' + (meter.bar + 1)
  leds.forEach((led, i) => led.classList.toggle('hit', !!hits[i] && t - hits[i] < 0.102))
  const db = 20 * Math.log10(Math.max(0.00001, peak))
  const limited = !!clip && t - clip < 0.5
  const level = el('peak')
  level.classList.toggle('clip', limited)
  level.textContent = limited ? 'LIMIT' : db < -60 ? '−∞ dB' : Math.round(db) + ' dB'
  el('meter').style.setProperty('--off', 100 - 100 * clamp(1 + db / 48) + '%')
  peak *= Math.exp(-dt * 5)
  const build = s.armed && (meter.tension > 0 || s.groove === 3 || active.has('riser'))
  document.body.classList.toggle('building', build)
  el('state').textContent = !s.armed
    ? 'Standby'
    : build
      ? 'Build'
      : s.groove === 0
        ? 'Breakdown'
        : active.has('stutter')
          ? 'Stutter'
          : active.has('dive')
            ? 'Tape stop'
            : 'Armed'
  document.body.style.setProperty('--lift', String(meter.tension))
  el('tension').style.setProperty('--tension', String(meter.tension))
  el('audio-state').textContent = audio.ready ? 'Audio online' : 'Audio idle'
  left.draw(s, meter, t, dim)
  right.draw(s, meter, t, dim)
  core.draw(
    s,
    meter,
    t,
    dim,
    audio.scope(),
    decay(t, hits[0], 4.7),
    decay(t, hits[1], 4.4),
    decay(t, impact, 2.6),
  )
}
update()
requestAnimationFrame(frame)
