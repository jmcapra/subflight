export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))
export const tau = 2 * Math.PI
export const divisions = ['1/2', '1/4', '1/8', '1/8T', '1/16', '1/32']
export const rates = [0.5, 1, 2, 3, 4, 8]
export const grooves = ['Breakdown', 'Half-Time Drop', 'Double Time', 'Snare Roll']
export const patches = ['Deep Wobble', 'Liquid Reese', 'Vowel Yoi', 'Metallic Tearout']
export const scales = [
  { name: 'F Minor', root: 29, notes: [-7, -5, -2, 0, 3, 5, 6, 7, 12] },
  { name: 'E Phrygian', root: 28, notes: [-7, -5, -2, 0, 1, 3, 5, 7, 12] },
  { name: 'G Minor', root: 31, notes: [-7, -5, -2, 0, 3, 5, 6, 7, 12] },
  { name: 'D Minor', root: 26, notes: [-7, -5, -2, 0, 3, 5, 6, 7, 12] },
]
export const kits = [
  { name: 'Sub Pressure', patch: 0, groove: 1, scale: 0, bpm: 140, rate: 2.5 / 6, filth: 0.46 },
  { name: 'Night Drive', patch: 1, groove: 0, scale: 2, bpm: 138, rate: 1.5 / 6, filth: 0.36 },
  { name: 'Acid Rain', patch: 2, groove: 2, scale: 3, bpm: 145, rate: 3.5 / 6, filth: 0.64 },
  { name: 'Overload', patch: 3, groove: 1, scale: 1, bpm: 150, rate: 4.5 / 6, filth: 0.81 },
]
export const fx = ['stutter', 'dive', 'riser', 'impact', 'laser', 'vox'] as const
export type Effect = (typeof fx)[number]
export type Settings = {
  armed: boolean
  volume: number
  bpm: number
  groove: number
  patch: number
  scale: number
  bend: number
  pitch: number
  energy: number
  rate: number
  filth: number
  lock: boolean
  sync: boolean
}
export function defaults(): Settings {
  const { patch, groove, scale, bpm, rate, filth } = kits[0]
  return {
    armed: false,
    bend: 0,
    volume: 0.76,
    lock: true,
    sync: true,
    patch,
    groove,
    scale,
    bpm,
    rate,
    filth,
    pitch: 3.5 / 9,
    energy: 0.63,
  }
}
const names = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
export const noteName = (midi: number, octave = true) =>
  names[midi % 12] + (octave ? Math.floor(midi / 12) - 1 : '')
const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const unlockedNote = (notes: number[], x: number) => notes[0] + x * (notes.at(-1)! - notes[0])
export const freeRate = (x: number) => 0.35 * 70 ** x
export function pitchLabel(s: Settings, i: number) {
  const { root, notes } = scales[s.scale]
  if (s.lock) return noteName(root + notes[i], false)
  return frequency(root + unlockedNote(notes, (i + 0.5) / notes.length)).toFixed(0)
}
export function voice(s: Settings) {
  const { notes, root } = scales[s.scale]
  const x = s.pitch * notes.length,
    band = Math.min(notes.length - 1, Math.floor(x))
  const local = x - band - 0.5
  const semi = s.lock ? notes[band] + 0.24 * local : unlockedNote(notes, s.pitch)
  const hz = frequency(root + semi + s.bend)
  const zone = Math.min(5, Math.floor(s.rate * 6))
  const speed = s.sync ? (rates[zone] * s.bpm) / 60 : freeRate(s.rate)
  return {
    hz,
    band,
    zone,
    speed,
    note: noteName(Math.round(root + semi)),
    division: s.sync ? divisions[zone] : speed.toFixed(1) + ' Hz',
  }
}

export type Command = { settings: Settings } | { effect: Effect; on: boolean }
export type Meter = {
  step: number
  bar: number
  phase: number
  hits: number
  wobble: number
  peak: number
  sub: number
  tension: number
  limiting: boolean
  dropped: boolean
}
export const silent: Meter = {
  step: 0,
  bar: 0,
  phase: 0,
  hits: 0,
  wobble: 0,
  peak: 0,
  sub: 0,
  tension: 0,
  limiting: false,
  dropped: false,
}
