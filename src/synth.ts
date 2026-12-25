import { clamp, defaults, silent, tau, voice, type Command, type Meter } from './music.ts'
import { instruments, pattern, Sample } from './percussion.ts'

// Topology-preserving state-variable filter. Recalculate the coefficient at
// control rate, then integrate at audio rate even during a fast stick sweep.
class Filter {
  s1 = 0
  s2 = 0
  g = 0
  k = 0
  norm = 1
  band = 0
  low = 0
  tune(hz: number, damping: number, sr: number) {
    this.g = Math.tan(Math.PI * Math.min(hz / sr, 0.42))
    this.k = damping
    this.norm = 1 / (1 + this.g * (this.g + this.k))
  }
  tick(x: number) {
    this.band = (this.s1 + this.g * (x - this.s2)) * this.norm
    this.low = this.s2 + this.g * this.band
    this.s1 = 2 * this.band - this.s1
    this.s2 = 2 * this.low - this.s2
  }
}

const sine = (p: number) => Math.sin(p * tau)
function saw(p: number, d: number) {
  // Round the reset over two samples (polyBLEP).
  if (p < d) return 2 * p - 1 + (1 - p / d) ** 2
  if (p > 1 - d) return 2 * p - 1 - (1 + (p - 1) / d) ** 2
  return 2 * p - 1
}
class Bass {
  phase = 0
  a = 0
  b = 0
  mod = 0
  freq = 43.65
  filter = new Filter()
  mouth = new Filter()
  edge = new Filter()
  sub = 0
  mid = 0
  drive = 0
  width = 0
  vowel = 0
  depth = 0
  fm = 0
  ratio = 2
  gain = 0
  control(sr: number, patch: number, filth: number, wob: number, energy: number, tension: number) {
    const reese = patch === 1,
      yoi = patch === 2,
      metal = patch === 3
    const f = filth
    this.width = reese ? 0.013 : 0.003 + f * 0.004
    const bite = metal ? 0.6 + 0.4 * f : clamp((f - 0.54) * 2.2)
    this.vowel = yoi ? 1 : 0.87 * clamp(1 - Math.abs(f - 0.68) * 4)
    this.fm = (0.13 + f * 0.64 + bite * 3.9) * (0.32 + 0.68 * wob)
    this.ratio = metal ? 3.5 : 2
    this.drive = 1.4 + f * 2.3 + 1.8 * bite
    this.depth = clamp((reese ? 0.44 : 0.12) + f * 0.16 + wob * (reese ? 0.65 : 0.91))
    const cutoff = 88 + ((reese ? 200 : 45) + f * 2240 + 2100 * bite) * (0.05 + 0.95 * wob * wob)
    this.filter.tune(cutoff, 0.74 - 0.38 * f, sr)
    this.mouth.tune(310 + 590 * wob, 0.2, sr)
    this.edge.tune(2200 - 1080 * wob, 0.16, sr)
    this.gain = energy * (1 - 0.85 * tension)
  }
  tick(hz: number, sr: number, wob: number) {
    this.freq += (hz - this.freq) * (110 / sr)
    const step = this.freq / sr
    this.phase = (this.phase + step) % 1
    const da = step * 2 * (1 - this.width),
      db = step * 2 * (1 + this.width)
    this.a = (this.a + da) % 1
    this.b = (this.b + db) % 1
    this.mod = (this.mod + step * this.ratio) % 1
    const raw =
      0.63 * (saw(this.a, da) + saw(this.b, db)) +
      0.79 * sine(this.phase * 2 + (this.fm * sine(this.mod)) / tau)
    this.filter.tick(raw)
    this.mouth.tick(raw)
    this.edge.tick(raw)
    const form = 0.32 * this.mouth.band + 0.22 * this.edge.band
    const body = this.filter.low * (1 - 0.78 * this.vowel) + form * this.vowel * 1.4
    this.sub = this.gain * (0.62 * sine(this.phase) + 0.08 * sine(2 * this.phase)) * (0.68 + 0.32 * wob)
    this.mid = 0.45 * this.gain * this.depth * Math.tanh(body * this.drive)
    return this.sub + this.mid
  }
}

class Loop {
  data: Float32Array
  head = 0
  constructor(size: number) {
    this.data = new Float32Array(size)
  }
  put(x: number) {
    this.data[this.head] = x
    this.head = (this.head + 1) % this.data.length
  }
  at(delay: number) {
    const n = this.data.length
    const index = (this.head + n - delay) % n,
      i = Math.floor(index)
    return this.data[i] + (index - i) * (this.data[(i + 1) % n] - this.data[i])
  }
}

// The transport, envelopes and repeat buffer all use the audio sample clock.
// This class is shared by the AudioWorklet and the offline render tests.
export class Synth {
  sr: number
  params = defaults()
  target = voice(this.params)
  bass = new Bass()
  drums: Record<keyof ReturnType<typeof instruments>, Sample>
  repeat: Loop
  echo: Loop
  meter: Meter = { ...silent }
  sample = 0
  pos = 0
  step = -1
  pulse = 0
  hitDecay = 0
  amp = 0
  gain = 0
  filth = 0
  energy = 0
  wob = 0
  rising = false
  rise = 0
  stutter = false
  captured = 0
  gate = 0
  length = 0
  offset = 0
  dive = false
  depth = 0
  drag = 0
  seed = 23
  noise = 0
  whine = 0
  limiter = 1
  dc = 0
  previous = 0
  constructor(sr: number) {
    this.sr = sr
    const waves = instruments(sr)
    this.drums = {
      kick: new Sample(waves.kick),
      snare: new Sample(waves.snare),
      hat: new Sample(waves.hat),
      open: new Sample(waves.open),
      impact: new Sample(waves.impact),
      laser: new Sample(waves.laser),
      vox: new Sample(waves.vox),
    }
    this.repeat = new Loop(sr * 2)
    this.echo = new Loop(sr)
  }
  start() {
    this.captured = 0
    this.step = -1
    this.pos = 1
    this.pulse = 0
    this.meter.bar = 0
  }
  drop() {
    this.rise = 0
    this.rising = false
    this.params.groove = 1
    this.start()
    this.drums.impact.play(0.67)
    this.meter.dropped = true
  }
  command(msg: Command) {
    if ('settings' in msg) {
      const s = msg.settings
      if (s.armed && !this.params.armed) this.start()
      if (!s.armed && this.params.armed) {
        this.rising = this.stutter = this.dive = false
        this.rise = 0
        this.meter.bar = this.meter.step = this.meter.phase = 0
      }
      this.params = { ...s }
      this.target = voice(s)
      return
    }
    const { on, effect } = msg
    if (effect === 'riser') {
      if (!on && this.rising) this.drop()
      this.rising = on
    } else if (effect === 'stutter') {
      if (on && !this.stutter) {
        this.offset = 0
        this.length = Math.round((this.sr * 15) / this.params.bpm)
      }
      this.stutter = on
    } else if (effect === 'dive') {
      if (on && !this.dive) this.depth = this.drag = 0
      this.dive = on
    } else if (on) this.drums[effect].play(1)
  }
  advance() {
    const d = this.drums
    this.step = (this.step + 1) % 64
    const bar = this.step >> 4,
      step = this.step % 16
    this.meter.step = step
    this.meter.bar = bar
    const p = pattern(this.params.groove, step, bar, this.rise)
    const swing = step % 2 ? Math.round(0.012 * this.sr) : 0
    if (p.kick) {
      d.kick.play(p.kick)
      this.hitDecay = 1
    }
    if (p.snare) d.snare.play(p.snare)
    if (p.hat) d.hat.play(p.hat, swing)
    if (p.open) d.open.play(p.open)
    this.meter.hits |= (p.kick ? 1 : 0) | (p.snare ? 2 : 0) | (p.hat || p.open ? 4 : 0)
    if (this.params.sync && step % 8 === 0) this.pulse = 0
  }
  readMeter() {
    const m = { ...this.meter }
    this.meter.hits = this.meter.peak = this.meter.sub = 0
    this.meter.limiting = this.meter.dropped = false
    return m
  }
  render(left: Float32Array, right: Float32Array) {
    const sr = this.sr,
      s = this.params,
      d = this.drums,
      m = this.meter
    const delta = s.bpm / (15 * sr),
      echoTime = (22.5 * sr) / s.bpm
    for (let i = 0; i < left.length; i++) {
      if (s.armed) {
        if (this.rising && (this.rise += delta / 32) >= 1) this.drop()
        if (this.pos >= 1) {
          this.pos -= 1
          this.advance()
        }
        this.pos += delta
        this.pulse = (this.pulse + this.target.speed / sr) % 1
      }
      this.amp += ((Number(s.armed) - this.amp) * 290) / sr
      this.gain += ((s.volume - this.gain) * 100) / sr
      this.filth += ((s.filth - this.filth) * 120) / sr
      this.energy += ((s.energy - this.energy) * 115) / sr
      const build = this.rising ? this.rise : s.groove === 3 && s.armed ? (this.step + this.pos) / 64 : 0
      if ((this.sample++ & 15) === 0) {
        this.wob = 0.5 + 0.5 * Math.cos(tau * this.pulse - 0.62)
        this.bass.control(sr, s.patch, this.filth, this.wob, this.energy, build)
      }
      const grooveGain = s.groove === 0 ? 0.52 : 1
      const bass = this.bass.tick(this.target.hz, sr, this.wob) * grooveGain * (1 - 0.93 * this.hitDecay)
      this.hitDecay *= 1 - 20 / sr
      m.sub = Math.max(m.sub, Math.abs(this.bass.sub) * this.amp)
      const kick = d.kick.read(),
        snare = d.snare.read(),
        hats = d.hat.read() + d.open.read()
      const shot = d.impact.read() * 0.86 + d.laser.read() + d.vox.read()
      let lift = 0
      if (build > 0) {
        this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
        const n = this.seed / 2147483648 - 1
        this.noise += (n - this.noise) * (0.05 + 0.55 * build)
        this.whine = (this.whine + (160 * 2 ** (3 * build)) / sr) % 1
        lift = build * (0.3 * this.noise + 0.11 * sine(this.whine + 0.12 * sine(this.whine * 3)))
      }
      const l = this.echo.at(echoTime),
        r = this.echo.at(1.5 * echoTime)
      this.echo.put(
        0.53 * shot + (snare * 0.17 + hats * 0.18 + lift * 0.6 + this.bass.mid * 0.085) * this.amp + l * 0.28,
      )
      let x = this.amp * (kick * 0.98 + snare * 0.77 + hats * 0.41 + bass + lift) + shot
      // Starting from silence needs a complete slice before the first repeat.
      const repeatNow = this.stutter && this.captured >= this.length + 100
      this.gate += ((Number(repeatNow) - this.gate) * 620) / sr
      if (this.gate > 0.0001) {
        // Freeze the write head while repeating. Crossfade the loop seam to avoid clicks.
        const blend = clamp(this.offset / 100)
        const cut =
          this.repeat.at(this.length + 100 - this.offset) * blend +
          this.repeat.at(100 - this.offset) * (1 - blend)
        x += (cut - x) * this.gate
        this.offset = (this.offset + 1) % this.length
      } else {
        this.repeat.put(x)
        this.captured++
      }
      if (this.dive) {
        this.depth = Math.min(1, this.depth + 1 / (0.68 * sr))
        if (this.depth < 1) this.drag += this.depth
      } else this.depth = Math.max(0, this.depth - 1 / (0.018 * sr))
      if (this.depth > 0) {
        const fade = clamp(this.depth * 38)
        x = x * (1 - fade) + this.repeat.at(1 + this.drag) * fade * (1 - this.depth ** 3)
      }
      this.dc = x - this.previous + 0.9975 * this.dc
      this.previous = x
      const a = (this.dc + l * 0.44) * this.gain,
        b = (this.dc + r * 0.44) * this.gain
      const peak = Math.max(Math.abs(a), Math.abs(b))
      this.limiter = Math.min(this.limiter + ((1 - this.limiter) * 11) / sr, 0.98 / Math.max(peak, 0.001))
      if (this.limiter < 0.97) m.limiting = true
      left[i] = 0.985 * Math.tanh(a * this.limiter * 1.35)
      right[i] = 0.985 * Math.tanh(b * this.limiter * 1.35)
      m.peak = Math.max(m.peak, Math.abs(left[i]), Math.abs(right[i]))
      m.tension = build
    }
    m.phase = s.armed ? this.pos : 0
    m.wobble = this.wob
  }
}
