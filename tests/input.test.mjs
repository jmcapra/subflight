import { test } from 'node:test'
import assert from 'node:assert/strict'
import { autoMap, binding, normalized, frame, Controller } from '../src/controller.ts'
import { joystickReports } from '../src/hid.ts'
const device = (axes, buttons, mode = '') =>
  frame({
    id: 'USB joystick',
    mapping: mode,
    index: 0,
    axes: Array(axes).fill(0),
    buttons: Array(buttons).fill({ value: 0 }),
  })
test('compact and expanded radios, analog switches and standard gamepads', () => {
  for (const [axes, buttons] of [
    [4, 2],
    [4, 4],
    [8, 0],
    [10, 15],
    [16, 24],
  ]) {
    const d = device(axes, buttons)
    const m = autoMap(d, d.mode)
    assert.equal(m.pitch.src, 'a3')
    assert.equal(m.energy.src, 'a2')
    assert.equal(m.arm.kind, 'switch')
    const inputs = Object.values(m).map((b) => b.src)
    assert.equal(new Set(inputs).size, inputs.length)
    assert.equal(Object.keys(d.raw).length, axes + buttons)
    assert.ok(inputs.every((src) => src in d.raw))
  }
  const pad = autoMap(device(4, 17, 'standard'), 'pad')
  assert.equal(pad.energy.src, 'b7')
  assert.equal(pad.filth.invert, true)
  assert.equal(pad.arm.kind, 'toggle')
})
test('range, deadzone, expo and inversion compose around an asymmetric neutral', () => {
  const b = {
    ...binding('a0', 'pitch', 'radio'),
    min: -0.6,
    center: 0.1,
    max: 0.93,
    dead: 0.1,
    expo: 0.8,
    invert: true,
  }
  assert.equal(normalized(0.14, b), 0.5)
  assert.equal(normalized(-1, b), 1)
  assert.equal(normalized(0.93, b), 0)
  assert.ok(normalized(0.5, b) > 0.34)
})
test('learning captures the moved input, swaps conflicting roles and suppresses parked switches', () => {
  const input = new Controller()
  const d = device(8, 4)
  input.device = d
  d.raw.b0 = 1
  input.connect()
  const calls = []
  input.onAction = (...args) => calls.push(args)
  input.read(d)
  assert.equal(
    calls.findIndex(([role]) => role === 'arm'),
    -1,
  )
  input.listen('filth')
  d.raw.a0 = 0.05
  input.read(d)
  assert.equal(input.learn, 'filth')
  d.raw.a0 = 0.87
  input.read(d)
  assert.equal(input.map.filth.src, 'a0')
  assert.equal(input.map.rate.src, 'a1')
  input.read(d)
  d.raw.b0 = 0
  input.read(d)
  assert.deepEqual(calls.at(-1), ['arm', 0, 'switch'])
  assert.equal(input.ranges.a0.max, 0.87)
})
test('direct HID parses unaligned signed axes, switch bits, padding and multiple IDs', () => {
  const { frame, read } = joystickReports(
    [
      {
        usagePage: 1,
        usage: 4,
        inputReports: [
          {
            reportId: 1,
            items: [
              { reportSize: 1, reportCount: 3, logicalMaximum: 1 },
              { reportSize: 10, reportCount: 2, logicalMinimum: -512, logicalMaximum: 511 },
              { reportCount: 1, reportSize: 1, isConstant: true },
            ],
          },
          { reportId: 2, items: [{ reportSize: 8, reportCount: 6, logicalMaximum: 255 }] },
        ],
      },
    ],
    'Multichannel',
  )
  const packed = 5 + (512 << 3) + (511 << 13)
  read(1, new DataView(Uint8Array.of(packed, packed >> 8, packed >> 16).buffer))
  read(2, new DataView(Uint8Array.of(255, 0, 0, 0, 0, 255).buffer))
  assert.deepEqual(frame.raw, {
    a0: -1,
    a1: 1,
    a2: 1,
    a3: -1,
    a4: -1,
    a5: -1,
    a6: -1,
    a7: 1,
    b0: 1,
    b1: 0,
    b2: 1,
  })
})
