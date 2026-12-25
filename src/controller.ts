import { DirectRadio } from './hid.ts'
import { clamp, type Effect } from './music.ts'

export const roles = {
  pitch: 'Pitch',
  energy: 'Bass energy',
  rate: 'Wobble rate',
  filth: 'Filth',
  bend: 'Pitch bend',
  arm: 'Arm beat',
  patch: 'Bass patch',
  groove: 'Drum groove',
  stutter: 'Stutter',
  dive: 'Tape stop',
  riser: 'Riser',
  impact: 'Impact',
  laser: 'Laser',
  vox: 'Vox',
  kit: 'Kit',
  scale: 'Scale',
  sync: 'Rate sync',
  lock: 'Scale lock',
  volume: 'Volume',
  tempo: 'Tempo',
  prevPatch: 'Previous bass',
  prevGroove: 'Previous beat',
}
export type Role = keyof typeof roles
export type Source = `a${number}` | `b${number}`
export type Mode = 'radio' | 'pad'
export type Frame = {
  id: string
  index: number
  mode: Mode
  axes: number
  buttons: number
  raw: Partial<Record<Source, number>>
}
export type Range = { min: number; center: number; max: number }
export type Bind = Range & {
  src: Source
  invert: boolean
  expo: number
  dead: number
  kind: 'continuous' | 'toggle' | 'switch' | 'hold'
}
export type MapSet = Partial<Record<Role, Bind>>
export const held: Effect[] = ['stutter', 'dive', 'riser']
export const continuous: Role[] = ['pitch', 'rate', 'filth', 'energy', 'bend', 'volume', 'tempo']
export const isAxis = (src: Source) => src[0] === 'a'
export const label = (src: Source) => (isAxis(src) ? 'Axis ' : 'Button ') + (Number(src.slice(1)) + 1)

export function frame(p: Gamepad): Frame {
  const raw: Frame['raw'] = {}
  p.axes.forEach((n, i) => (raw[`a${i}`] = clamp(n, -1, 1)))
  p.buttons.forEach((b, i) => (raw[`b${i}`] = clamp(b.value ?? Number(b.pressed))))
  return {
    id: p.id,
    index: p.index,
    mode: p.mapping === 'standard' ? 'pad' : 'radio',
    raw,
    axes: p.axes.length,
    buttons: p.buttons.length,
  }
}
export function binding(src: Source, role: Role, mode: Mode): Bind {
  const axis = isAxis(src)
  const stick = axis && Number(src.slice(1)) < 4
  const continuousRole = continuous.includes(role)
  return {
    src,
    min: axis ? -1 : 0,
    center: axis ? 0 : 0.5,
    max: 1,
    invert: mode === 'pad' && (src === 'a1' || src === 'a3'),
    expo: stick && role !== 'energy' ? 0.18 : 0,
    dead: stick && role !== 'energy' ? (mode === 'pad' ? 0.085 : 0.022) : 0,
    kind: continuousRole
      ? 'continuous'
      : held.includes(role as Effect)
        ? 'hold'
        : axis || (mode === 'radio' && role === 'arm')
          ? 'switch'
          : 'toggle',
  }
}
export function autoMap(device: Frame, mode: Mode): MapSet {
  const map: MapSet = {}
  const add = (role: Role, src: Source) => {
    if (src in device.raw) map[role] = binding(src, role, mode)
  }
  if (mode === 'pad') {
    add('pitch', 'a0')
    add('bend', 'a1')
    add('rate', 'a2')
    add('filth', 'a3')
    add('energy', 'b7')
    add('arm', 'b9')
    add('prevPatch', 'b4')
    add('patch', 'b5')
    add('prevGroove', 'b14')
    add('groove', 'b15')
    add('kit', 'b12')
    add('scale', 'b13')
    add('stutter', 'b0')
    add('dive', 'b1')
    add('impact', 'b2')
    add('riser', 'b3')
    add('laser', 'b6')
    add('vox', 'b10')
    add('sync', 'b11')
    add('lock', 'b8')
  } else {
    // AETR joystick order. All assignments can be learned again, including switches
    // encoded as axes and pots after the last ordinary joystick channel.
    const primary: Role[] = ['rate', 'filth', 'energy', 'pitch']
    primary.forEach((role, i) => add(role, `a${i}`))
    const extra: Role[] = [
      'arm',
      'patch',
      'groove',
      'stutter',
      'riser',
      'dive',
      'impact',
      'laser',
      'vox',
      'kit',
      'sync',
      'lock',
      'scale',
      'volume',
      'tempo',
    ]
    const aux = Object.keys(device.raw).slice(4) as Source[]
    // Prefer buttons for momentaries and proportional axes for selectors.
    const take = (role: Role, wantAxis: boolean) => {
      if (!aux.length) return
      const idx = aux.findIndex((src) => isAxis(src) === wantAxis)
      add(role, aux.splice(idx === -1 ? 0 : idx, 1)[0])
    }
    for (const role of extra) take(role, ['patch', 'groove', 'volume', 'tempo'].includes(role))
  }
  return map
}
export function normalized(n: number, b: Bind) {
  let v = clamp((n - b.center) / Math.max(0.001, n < b.center ? b.center - b.min : b.max - b.center), -1, 1)
  v = Math.sign(v) * clamp((Math.abs(v) - b.dead) / (1 - b.dead))
  v = v * (1 - b.expo) + v ** 3 * b.expo
  return 0.5 + (b.invert ? -v : v) * 0.5
}

export type Action = (role: Role, value: number, kind: Bind['kind']) => void
const pref = 'subflight.inputs.1.'
export class Controller {
  device?: Frame
  devices: Frame[] = []
  selected?: number
  mode: Mode = 'pad'
  map: MapSet = {}
  ranges: Partial<Record<Source, Range>> = {}
  learn?: Role
  baseline: Frame['raw'] = {}
  last: Partial<Record<Role, number>> = {}
  direct = new DirectRadio()
  blocked = false
  onAction: Action = () => {}
  onChange: () => void = () => {}
  onBind: (r: Role) => void = () => {}
  onRelease: () => void = () => {}
  get key() {
    return pref + this.device?.id + '.' + this.device?.axes + '.' + this.device?.buttons
  }
  poll() {
    let list: (Gamepad | null)[] = []
    if (!this.blocked) {
      try {
        list = navigator.getGamepads?.() ?? []
      } catch {
        this.blocked = true
        this.onChange()
      }
    }
    const frames = Array.from(list)
      .filter((p): p is Gamepad => !!p && p.connected !== false)
      .map(frame)
    if (this.direct.current) frames.push(this.direct.current)
    const changed =
      frames.length !== this.devices.length ||
      frames.some((f, i) => f.id !== this.devices[i].id || f.index !== this.devices[i].index)
    this.devices = frames
    const d = frames.find((f) => f.index === this.selected) ?? frames[0]
    const prev = this.device
    this.device = d
    if (
      prev?.index !== d?.index ||
      prev?.id !== d?.id ||
      prev?.axes !== d?.axes ||
      prev?.buttons !== d?.buttons
    ) {
      this.selected = d?.index
      this.connect()
    } else if (changed) this.onChange()
    if (d) this.read(d)
  }
  connect(mode?: Mode, reset = false) {
    this.onRelease()
    this.learn = undefined
    this.map = {}
    this.last = {}
    this.ranges = {}
    const d = this.device
    if (d) {
      this.mode = mode ?? d.mode
      let saved
      try {
        saved = JSON.parse(localStorage.getItem(this.key) ?? 'null')
      } catch {
        /* Storage is optional. */
      }
      if (!reset && saved && (!mode || mode === saved.mode)) {
        this.mode = saved.mode
        this.map = saved.map
      } else this.map = autoMap(d, this.mode)
      this.save()
    }
    this.onChange()
  }
  save() {
    if (!this.device) return
    try {
      localStorage.setItem(this.key, JSON.stringify({ mode: this.mode, map: this.map }))
    } catch {
      /* Session only. */
    }
  }
  listen(role?: Role) {
    this.onRelease()
    this.learn = role
    this.baseline = { ...this.device?.raw }
    this.last = {}
  }
  assign(role: Role, src?: Source) {
    this.onRelease()
    const old = this.map[role]
    delete this.map[role]
    if (src) {
      for (const [r, b] of Object.entries(this.map)) {
        if (b.src !== src) continue
        delete this.map[r as Role]
        if (old) this.map[r as Role] = binding(old.src, r as Role, this.mode)
      }
      this.map[role] = old?.src === src ? old : binding(src, role, this.mode)
    }
    this.listen()
    this.save()
    this.onBind(role)
  }
  read(d: Frame) {
    let best: Source | undefined,
      distance = 0.26
    for (const [name, n] of Object.entries(d.raw)) {
      const src = name as Source
      if (n === undefined) continue
      const range = (this.ranges[src] ??= { min: n, center: isAxis(src) ? n : 0.5, max: n })
      range.min = Math.min(n, range.min)
      range.max = Math.max(n, range.max)
      const moved = Math.abs(n - (this.baseline[src] ?? n))
      if (moved > distance) {
        distance = moved
        best = src
      }
    }
    if (this.learn) {
      if (best) this.assign(this.learn, best)
      return
    }
    for (const [name, b] of Object.entries(this.map)) {
      const role = name as Role,
        raw = d.raw[b.src]
      if (raw === undefined) continue
      const value = normalized(raw, b)
      const prev = this.last[role]
      const gate = value > (prev !== undefined && prev > 0.55 ? 0.55 : 0.65)
      const continuous = b.kind === 'continuous'
      const selector = b.kind === 'switch' && ['patch', 'groove', 'scale', 'kit'].includes(role)
      const next = continuous || selector ? value : Number(gate)
      // Never fire a parked switch or an already held trigger on plug-in.
      // Radio throttle is absolute. A resting gamepad trigger leaves energy latched.
      if (prev === undefined) {
        this.last[role] = next
        if (continuous && this.mode === 'radio' && ['energy', 'rate', 'pitch', 'filth'].includes(role))
          this.onAction(role, next, b.kind)
        continue
      }
      if (Math.abs(prev - next) < (selector ? 0.08 : continuous ? 0.003 : 1)) continue
      this.last[role] = next
      if (b.kind === 'toggle' && !gate) continue
      this.onAction(role, next, b.kind)
    }
  }
}
