import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Synth } from '../src/synth.ts'
import { defaults, voice, rates } from '../src/music.ts'
import { pattern } from '../src/percussion.ts'

function setup(options = {}, sr = 48000) {
  const synth = new Synth(sr)
  synth.command({ settings: { ...defaults(), armed: true, ...options } })
  return synth
}
function run(synth, seconds) {
  const left = new Float32Array(128),
    right = new Float32Array(128)
  let sum = 0,
    peak = 0,
    count = 0
  while (count < synth.sr * seconds) {
    synth.render(left, right)
    for (let i = 0; i < 128; i++) {
      sum += left[i] ** 2 + right[i] ** 2
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    }
    count += 128
  }
  assert.ok(Number.isFinite(peak) && peak < 1)
  return Math.sqrt(sum / (count * 2))
}
test('locked notes include the F1 root, blue note and octave with a little bend', () => {
  const s = defaults()
  assert.ok(Math.abs(voice(s).hz - 43.654) < 0.01)
  assert.equal(voice({ ...s, pitch: 6.5 / 9 }).note, 'B1')
  assert.equal(voice({ ...s, pitch: 8.5 / 9 }).note, 'F2')
  for (const pitch of [3.02 / 9, 3.98 / 9]) assert.ok(Math.abs(voice({ ...s, pitch }).hz - 43.654) < 0.4)
  for (const [index, rate] of rates.entries())
    assert.equal(voice({ ...s, rate: (index + 0.5) / 6, bpm: 120 }).speed, rate * 2)
  assert.ok(voice({ ...s, sync: false, rate: 1 }).speed > 20)
})
test('grooves have a firm downbeat, beat-three snare and distinct kick patterns', () => {
  assert.equal(pattern(1, 0, 0, 0).kick, 1)
  assert.equal(pattern(1, 8, 0, 0).snare, 1)
  assert.equal(pattern(1, 4, 0, 0).snare, 0)
  assert.ok(pattern(2, 4, 0, 0).snare > 0.8)
  assert.ok(pattern(3, 15, 3, 0).snare > 0.8)
  assert.equal(pattern(0, 6, 0, 0).kick, 0)
})
test('sample clock stays in phase at both output rates across a BPM change', () => {
  for (const sr of [44100, 48000]) {
    const e = setup({ bpm: 120 }, sr)
    run(e, 2.01)
    assert.equal(e.step, 16)
    e.command({ settings: { ...e.params, bpm: 180 } })
    run(e, 2)
    assert.equal(e.step, 40)
  }
})
test('all four timbres render a strong and distinct beat, then decay to silence', () => {
  const waves = []
  for (let patch = 0; patch < 4; patch++) {
    const e = setup({ patch })
    const energy = run(e, 1.6)
    const wave = new Float32Array(24000)
    e.render(wave, new Float32Array(wave.length))
    for (const other of waves) {
      const error = wave.reduce((sum, x, i) => sum + (x - other[i]) ** 2, 0)
      assert.ok(Math.sqrt(error / wave.length) > 0.04)
    }
    waves.push(wave)
    assert.ok(energy > 0.16 && energy < 0.55)
    assert.ok(e.meter.sub > 0.2)
    e.command({ settings: { ...e.params, armed: false } })
    run(e, 2)
    assert.ok(run(e, 0.2) < 0.001)
  }
})
test('full-scale sweeps and long FX holds stay finite, restart on drop', () => {
  const e = setup({ bpm: 200, volume: 1, filth: 1, energy: 1, patch: 3, groove: 3 })
  const toggle = (effect, on) => e.command({ effect, on })
  run(e, 0.33)
  toggle('stutter', true)
  assert.ok(run(e, 0.4) > 0.04)
  toggle('stutter', false)
  toggle('dive', true)
  run(e, 4)
  toggle('dive', false)
  toggle('riser', true)
  run(e, 1.1)
  assert.ok(e.readMeter().tension > 0.4)
  run(e, 1.32)
  assert.equal(e.readMeter().dropped, true)
  assert.equal(e.params.groove, 1)
  assert.equal(e.step, 0)
  toggle('riser', true)
  run(e, 0.2)
  toggle('riser', false)
  run(e, 0.02)
  assert.equal(e.step, 0)
  assert.equal(e.readMeter().dropped, true)
})
test('one-shots play independently with the transport stopped', () => {
  for (const effect of ['laser', 'impact', 'vox']) {
    const e = setup({ armed: false })
    assert.equal(run(e, 0.05), 0)
    e.command({ effect, on: true })
    assert.ok(run(e, 0.18) > 0.04)
  }
})
test('a stutter started on the first downbeat captures audio before freezing', () => {
  const e = setup()
  e.command({ effect: 'stutter', on: true })
  assert.ok(run(e, 0.1) > 0.12)
  assert.ok(run(e, 0.4) > 0.12)
})
