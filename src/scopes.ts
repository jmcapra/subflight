import { clamp, divisions, noteName, scales, tau, type Meter, type Settings } from './music.ts'
import { el } from './ui.ts'

type Pen = CanvasRenderingContext2D
const cyan = '#45edff',
  pink = '#ff48b6',
  lime = '#baff38',
  amber = '#ffbb54'
const line = (c: Pen, x: number, y: number, u: number, v: number) => {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.stroke()
}
function ring(c: Pen, x: number, y: number, r: number, a = 0, b = tau) {
  c.beginPath()
  c.arc(x, y, r, a, b)
  c.stroke()
}
function halo(c: Pen, x: number, y: number, r: number, color: string, intensity: number) {
  const grad = c.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, color)
  grad.addColorStop(0.46, color + '55')
  grad.addColorStop(1, color + '00')
  c.save()
  c.globalAlpha = intensity
  c.fillStyle = grad
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
  c.restore()
}
class Surface {
  canvas: HTMLCanvasElement
  c: Pen
  w = 1
  h = 1
  dpr = 1
  constructor(id: string) {
    this.canvas = el<HTMLCanvasElement>(id)
    this.c = this.canvas.getContext('2d')!
    const size = () => {
      this.w = this.canvas.clientWidth
      this.h = this.canvas.clientHeight
      this.dpr = Math.min(window.devicePixelRatio || 1, 2)
      this.canvas.width = Math.ceil(this.w * this.dpr)
      this.canvas.height = Math.ceil(this.h * this.dpr)
    }
    size()
    new ResizeObserver(size).observe(this.canvas)
  }
  begin() {
    this.c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.c.clearRect(0, 0, this.w, this.h)
    this.c.lineWidth = 1
    this.c.globalAlpha = 1
    return this.c
  }
}
export class Scope extends Surface {
  left: boolean
  trail: { x: number; y: number; t: number }[] = []
  constructor(left: boolean) {
    super(left ? 'left' : 'right')
    this.left = left
  }
  get grid() {
    const small = this.w < 265
    const x = this.left ? (small ? 13 : 20) : 2,
      y = 2
    const width = this.w - x - (this.left ? 2 : small ? 28 : 40),
      height = this.h - (small ? 21 : 27)
    return { x, y, width, height, small }
  }
  point(e: PointerEvent) {
    const { x, y, width, height } = this.grid,
      rect = this.canvas.getBoundingClientRect()
    return [clamp((e.clientX - rect.left - x) / width), clamp(1 - (e.clientY - rect.top - y) / height)]
  }
  draw(s: Settings, m: Meter, t: number, dim: boolean) {
    const c = this.begin(),
      { x, y, width: w, height: h, small } = this.grid
    if (w < 1 || h < 1) return
    const l = this.left,
      color = l ? cyan : pink,
      vx = l ? s.pitch : s.rate,
      vy = l ? s.energy : s.filth
    const scale = scales[s.scale],
      count = l ? scale.notes.length : 6
    const active = Math.min(count - 1, Math.floor(vx * count)),
      band = w / count
    const free = l ? !s.lock : !s.sync,
      wave = s.armed && !dim ? m.wobble : 0
    c.save()
    c.translate(x, y)
    const bg = c.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, l ? '#09171f' : '#1b0f1b')
    bg.addColorStop(0.7, l ? '#0a141d' : '#160e19')
    bg.addColorStop(1, '#0c1017')
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.fillStyle = color
    c.globalAlpha = free ? 0.035 : 0.075 + 0.035 * wave
    c.fillRect(free ? vx * w - band / 2 : band * active, 0, band, h)
    c.globalAlpha = 1
    // Subdivisions, major zone boundaries and a circular stick-throw scale.
    c.lineWidth = 0.8
    for (let i = 1; i < count * 3; i++) {
      c.strokeStyle = i % 3 === 0 ? color + '32' : color + '11'
      const X = Math.round((band * i) / 3) + 0.5
      line(c, X, 0, X, h)
    }
    for (let i = 1; i < 16; i++) {
      const Y = Math.round((h * i) / 16) + 0.5
      c.strokeStyle = color + (i % 4 ? '14' : '2e')
      line(c, 0, Y, w, Y)
    }
    const r = Math.min(w, h) * 0.426
    c.strokeStyle = color + '35'
    ring(c, w / 2, h / 2, r)
    ring(c, w / 2, h / 2, r * 0.53)
    c.save()
    c.translate(w / 2, h / 2)
    for (let i = 0; i < 72; i++) {
      c.rotate(tau / 72)
      c.strokeStyle = i % 6 ? color + '38' : color + '87'
      line(c, 0, r, 0, r - (i % 6 ? 2 : 6))
    }
    c.restore()
    c.strokeStyle = color + '88'
    c.setLineDash([3, 5])
    line(c, w / 2, 0, w / 2, h)
    line(c, 0, h / 2, w, h / 2)
    c.setLineDash([])
    c.strokeStyle = color + '65'
    c.strokeRect(0, 0, w, h)
    c.strokeStyle = color + 'ae'
    for (let i = 1; i < 40; i++) {
      const length = i % 5 === 0 ? 6 : 2
      for (const dir of [0, 1]) {
        const off = dir === 0 ? length : -length
        line(c, (w * i) / 40, h * dir, (w * i) / 40, h * dir + off)
        line(c, w * dir, (h * i) / 40, w * dir + off, (h * i) / 40)
      }
    }
    c.lineWidth = 1.8
    c.strokeStyle = color
    for (const a of [0, w])
      for (const b of [0, h]) {
        c.beginPath()
        c.moveTo(a, b + (b ? -10 : 10))
        c.lineTo(a, b)
        c.lineTo(a + (a ? -10 : 10), b)
        c.stroke()
      }
    // The readout below the grid doubles as a scale legend.
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `500 ${small ? (w < 147 ? 8 : 9) : 11}px "IBM Plex Mono", monospace`
    for (let i = 0; i < count; i++) {
      c.fillStyle = i === active && !free ? color : '#929eac'
      const label = l
        ? noteName(scale.root + scale.notes[i], false)
        : s.sync
          ? divisions[i]
          : (0.35 * 70 ** ((i + 0.5) / 6)).toFixed(1)
      c.fillText(label, (i + 0.5) * band, h + (small ? 13 : 16), band - (small ? 3 : 1))
    }
    const px = vx * w,
      py = (1 - vy) * h
    if (l) {
      c.fillStyle = '#24303a'
      c.fillRect(-x + 1, 0, 4, h)
      c.fillStyle = color
      c.fillRect(-x + 1, py, 4, h - py)
      for (let i = 0; i <= 4; i++) c.fillRect(-x + 7, (h * i) / 4, small ? 2 : 5, 1)
      c.fillStyle = '#deffff'
      c.fillRect(-x, py - 1, 7, 2)
    } else {
      c.textAlign = 'left'
      c.font = `500 ${small ? 9 : 11}px "IBM Plex Mono", monospace`
      const labels = ['FM', 'YOI', 'WUB', 'SUB']
      labels.forEach((a, i) => {
        c.fillStyle = clamp(Math.floor((1 - vy) * 4), 0, 3) === i ? color : '#9497a4'
        c.fillText(a, w + (small ? 6 : 11), (h * (i + 0.5)) / 4)
      })
    }
    c.save()
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    c.lineWidth = 1
    c.strokeStyle = color + 'b0'
    line(c, 0, py, w, py)
    line(c, px, 0, px, h)
    if (!dim) {
      halo(c, px, py, r * 0.9, color, 0.19 + wave * 0.07)
      const last = this.trail.at(-1)
      if (!last || last.x !== vx || last.y !== vy) this.trail.push({ x: vx, y: vy, t })
      while (this.trail.length && t - this.trail[0].t > 0.44) this.trail.shift()
      this.trail.forEach((p, i) => {
        const next = this.trail[i + 1]
        if (!next) return
        const f = 1 - (t - p.t) / 0.44
        c.globalAlpha = f * 0.84
        c.lineWidth = 1 + f * 5
        c.strokeStyle = color
        line(c, p.x * w, (1 - p.y) * h, next.x * w, (1 - next.y) * h)
      })
      c.globalAlpha = 1
    }
    c.restore()
    const rad = (small ? 10 : 15) + (l ? 0 : wave * 2.4)
    c.translate(px, py)
    c.lineWidth = 1.5
    c.strokeStyle = color
    c.fillStyle = color + '24'
    c.shadowColor = color
    c.shadowBlur = dim ? 0 : 11
    ring(c, 0, 0, rad)
    c.fill()
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4)
      line(c, rad - 3, 0, rad + 6, 0)
    }
    c.beginPath()
    c.arc(0, 0, rad * 0.38, 0, tau)
    c.fillStyle = color
    c.fill()
    c.beginPath()
    c.arc(0, 0, rad * 0.19, 0, tau)
    c.fillStyle = '#fff'
    c.fill()
    c.restore()
  }
}

// The core is drawn in polar coordinates. Sweeping through successive slices
// of a twisted annulus gives the bright folds without a texture or video loop.
export class Core extends Surface {
  constructor() {
    super('core')
  }
  draw(
    s: Settings,
    m: Meter,
    t: number,
    dim: boolean,
    trace: Float32Array,
    kick: number,
    snare: number,
    impact: number,
  ) {
    const c = this.begin()
    const cx = this.w / 2,
      cy = this.h / 2,
      r = Math.min(cx * 0.85, cy * 0.748)
    if (r < 1) return
    const live = s.armed && !dim
    const sub = live ? m.sub : 0,
      pulse = live ? m.wobble : 0
    const flash = dim ? 0 : Math.max(snare * 0.65, kick, impact),
      tension = dim ? 0 : m.tension
    const grit = s.filth * (live ? 1 : 0.38),
      time = dim ? 0 : t
    const base = r * (0.685 + 0.134 * sub + 0.034 * flash - 0.106 * tension)
    const color = c.createLinearGradient(-r, 0, r, 0)
    color.addColorStop(0, cyan)
    color.addColorStop(0.26, '#18cbff')
    color.addColorStop(0.48, '#7271ff')
    color.addColorStop(0.7, '#bd42ff')
    color.addColorStop(1, pink)
    c.save()
    c.translate(cx, cy)
    c.globalCompositeOperation = 'lighter'
    halo(c, -base * 0.73, 0, r * 0.97, cyan, dim ? 0.07 : 0.14 + 0.22 * sub)
    halo(c, base * 0.73, 0, r * 0.97, pink, dim ? 0.07 : 0.16 + 0.25 * sub)
    if (tension) halo(c, 0, 0, r * 1.4, amber, 0.3 * tension)
    if (flash) halo(c, 0, 0, r * 1.1, lime, 0.19 * flash)
    c.lineWidth = 0.8
    c.strokeStyle = '#37404f'
    ring(c, 0, 0, r)
    ring(c, 0, 0, r * 0.91)
    for (let i = 0; i < 144; i++) {
      const a = (tau * i) / 144,
        cos = Math.cos(a),
        sin = Math.sin(a),
        major = i % 6 === 0
      const radius = r * (major ? 1.057 : 1.025)
      c.strokeStyle = major ? '#85909e' : '#444b5b'
      line(c, cos * r, sin * r, cos * radius, sin * radius)
    }
    c.lineWidth = 2
    for (let i = 0; i < 4; i++) {
      c.strokeStyle = tension ? amber : i === 0 || i === 3 ? pink : cyan
      const a = (i * tau) / 4
      c.globalAlpha = 0.7
      ring(c, 0, 0, r * 0.957, a + 0.16, a + 0.33)
      ring(c, 0, 0, r * 0.957, a + 1.24, a + 1.41)
    }
    if (flash) {
      c.globalAlpha = 0.56 * flash
      c.strokeStyle = snare > kick ? '#ddfffa' : lime
      ring(c, 0, 0, r * (0.76 + (1 - flash) * 0.5))
    }
    c.lineWidth = 0.8
    for (let i = 0; i < 210; i++) {
      const a = i * 2.4 + time * 0.055
      const R = r * (0.5 + 0.75 * (Math.sin(i * 73.41) * 0.5 + 0.5))
      const x = Math.cos(a) * R,
        y = Math.sin(a) * R
      if (Math.abs(y) > r * 0.94) continue
      c.globalAlpha = (0.35 + 0.26 * Math.sin(i + time * 1.6)) * (dim ? 0.35 : 1)
      c.fillStyle = x < 0 ? cyan : pink
      c.fillRect(x, y, i % 4 ? 0.85 : 1.65, i % 4 ? 0.85 : 1.65)
    }
    const twist = time * (0.56 + s.rate * 0.37) + s.pitch * 3 + pulse * 0.43
    c.strokeStyle = color
    const layers = dim ? 21 : r < 92 ? 29 : 46
    const points = r < 90 ? 128 : 224
    for (let j = 0; j < layers; j++) {
      const v = (tau * j) / layers
      c.globalAlpha = (dim ? 0.32 : 0.415 + 0.065 * flash) + 0.137 * Math.cos(v - 0.8)
      c.beginPath()
      for (let k = 0; k <= points; k++) {
        const a = (k * tau) / points
        const fold = a * 3 + twist + Math.cos(2 * a + v - twist) * 0.76
        const wave =
          0.142 * Math.sin(fold + v) +
          0.105 * Math.sin(a * 2 - v + 0.5 * twist) +
          0.096 * Math.cos(v + 5 * a - twist * 0.76)
        const edge =
          (0.042 + grit * 0.12) * Math.sin(6 * a + v * 2 + twist) +
          0.075 * grit * Math.sin(a * 17 + twist * 3 - v * 2)
        const radius = base * (0.955 + wave * (0.7 + s.energy * 0.5) + edge)
        const X = radius * Math.cos(a) * (1 + 0.092 * Math.sin(v + twist))
        const Y = radius * Math.sin(a) * (0.935 + 0.1 * Math.sin(v - twist))
        c.lineTo(X, Y)
      }
      c.closePath()
      c.stroke()
    }
    // Oscilloscope. A low pilot wave breathes while disarmed.
    const span = cx > cy * 1.9 ? Math.max(r, cx - 87) : Math.min(cx - 2, 1.48 * r)
    c.globalAlpha = 0.45
    c.strokeStyle = color
    line(c, -span, 0, span, 0)
    const pilot = !s.armed && m.peak < 0.001
    c.beginPath()
    for (let i = 0; i < 401; i++) {
      const u = (i - 200) / 200,
        x = u * span
      const env = (1 - u * u) ** 2
      const signal = pilot
        ? (0.16 * Math.sin(x * 0.13 + time * 1.3) +
            0.105 * Math.sin(x * 0.27 + time) +
            0.04 * Math.sin(x * 0.58 + time * 3)) *
          Math.cos(x * 0.05 + time * 0.6)
        : trace[Math.floor((i / 401) * trace.length)]
      const y = signal * env * r * (dim ? 0.21 : pilot ? 0.47 : 0.54)
      c.lineTo(x, y)
    }
    c.globalAlpha = 0.88
    c.lineWidth = 1.45
    c.strokeStyle = color
    c.shadowBlur = dim ? 0 : 9
    c.shadowColor = '#51baff'
    c.stroke()
    c.lineWidth = 0.65
    c.strokeStyle = '#d0eaff'
    c.stroke()
    c.restore()
  }
}
