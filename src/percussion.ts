import { clamp, tau } from './music.ts'

// Velocities on a 16th-note grid. The final bar pushes into the next downbeat.
export function pattern(groove: number, step: number, bar: number, tension: number) {
  const roll = tension > 0 || groove === 3
  const intensity = Math.max(tension, (bar * 16 + step) / 64)
  let kick = 0,
    snare = 0,
    hat = 0,
    open = 0
  if (roll) {
    kick = step % 4 === 0 && intensity < 0.81 ? 0.85 : 0
    snare = step % (intensity < 0.25 ? 4 : intensity < 0.65 ? 2 : 1) === 0 ? 0.34 + 0.54 * intensity : 0
    hat = step % 4 === 2 ? 0.45 : 0
  } else {
    if (step === 0) kick = 1
    if (step === 8) snare = 1
    if (groove === 0) {
      kick *= 0.78
      snare *= 0.6
      if (step === 12 && bar % 2) kick = 0.55
      if (step % 4 === 2) hat = 0.37
    } else {
      if (step === (bar % 2 ? 5 : 6) || step === (bar % 2 ? 11 : 13)) kick = 0.87
      if ((bar === 2 && step === 3) || (bar === 3 && step === 14)) kick = 0.74
      if ((step === 15 && bar % 2) || (step === 7 && bar === 2)) snare = 0.27
      if (groove === 2) {
        if (step === 4 || step === 12) snare = 0.86
        if (step === 10) kick = 0.78
      }
      if (step % 2 === 0) hat = step % 4 === 0 ? 0.57 : 0.77
      else if (groove === 2 || step === 3 || step === 11 || bar === 3) hat = 0.33
      if (step === 10 || (step === 2 && bar % 2)) {
        open = 0.67
        hat = 0
      }
    }
  }
  return { kick, snare, hat, open }
}

// Render each transient once at the output sample rate. The kick settles near F1,
// and a delayed pair of noise bursts spreads the snare crack across the stereo tail.
function render(sr: number, duration: number, wave: (t: number, n: number, h: number) => number) {
  let seed = 4279,
    low = 0
  return Float32Array.from({ length: Math.round(sr * duration) }, (_, i) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1,
      t = i / sr
    low += 0.41 * (noise - low)
    return wave(t, noise, noise - low) * clamp(i / 6) * clamp((duration - t) * 100)
  })
}
const sin = (cycles: number) => Math.sin(cycles * tau)
const decay = (x: number) => Math.exp(-x)
const burst = (t: number, d: number) => (t >= d ? decay((t - d) * 170) : 0)
export function instruments(sr: number) {
  const kick = render(sr, 0.49, (t, _, h) => {
    const p = 44 * t + 2.97 * (1 - decay(65 * t)) + 1.5 * (1 - decay(12 * t))
    return (
      0.96 *
      Math.tanh((1.67 * sin(p) + 0.29 * sin(2 * p) * decay(26 * t)) * decay(9 * t) + h * decay(360 * t))
    )
  })
  const snare = render(sr, 0.52, (t, n, h) => {
    const p = 183 * t + 0.73 * (1 - decay(80 * t))
    const body = (0.94 * sin(p) + 0.41 * sin(p * 1.57)) * decay(20 * t)
    return (
      0.92 *
      Math.tanh(body + (0.4 * n + 0.97 * h) * (0.84 * decay(9.8 * t) + burst(t, 0.009) + burst(t, 0.021)))
    )
  })
  const metal = (t: number, h: number) =>
    h * 0.53 + 0.07 * sin(t * 6940 + 1.1 * sin(t * 7821)) + 0.055 * sin(t * 10360)
  const hat = render(sr, 0.12, (t, _, h) => metal(t, h) * decay(t * 61))
  const open = render(sr, 0.32, (t, _, h) => metal(t, h) * decay(t * 14))
  const impact = render(
    sr,
    1.6,
    (t, _, h) =>
      0.83 *
      Math.tanh(
        1.5 * sin(38 * t + 4 * (1 - decay(17 * t))) * decay(3 * t) +
          0.86 * h * decay(4 * t) +
          0.21 * sin(57 * t) * decay(4 * t),
      ),
  )
  const laser = render(sr, 0.56, (t, _, h) => {
    const p = 88 * t + 143 * (1 - decay(16 * t))
    return (0.44 * sin(p + 0.26 * sin(p * 2)) + 0.13 * h) * decay(6 * t)
  })
  // A pitched glottal pulse train through moving resonators, from 'ee' to 'ah'.
  let phase = 0
  const vox = render(sr, 0.52, (t, _, h) => {
    const q = clamp((t - 0.048) * 6)
    const fund = 125 + 41 * Math.sin(11 * t) - 24 * q
    phase = (phase + fund / sr) % 1
    const age = phase / fund
    const formant = (f: number) => sin(age * f) * decay(age * 460)
    return (
      0.59 *
      Math.tanh(
        0.28 * sin(phase) +
          formant(320 + 460 * q) +
          0.86 * formant(2280 - 1090 * q) +
          0.37 * formant(2780) +
          0.06 * h,
      ) *
      clamp(t * 65) *
      clamp((0.46 - t) * 6)
    )
  })
  return { kick, snare, hat, open, impact, laser, vox }
}

export class Sample {
  data: Float32Array
  gain = 0
  i = 0
  constructor(data: Float32Array) {
    this.data = data
  }
  play(gain: number, delay = 0) {
    this.gain = gain
    this.i = -delay
  }
  read() {
    if (this.i >= this.data.length) return 0
    const i = this.i++
    return i < 0 ? 0 : this.gain * this.data[i]
  }
}
