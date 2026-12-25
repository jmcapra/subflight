import type { Frame, Source } from './controller.ts'
import { clamp } from './music.ts'

// Generic Desktop joystick, gamepad and multi-axis controller collections.
// Only read input reports. No vendor commands or device configuration.
const usages = [4, 5, 8]
type Field = { src: Source; start: number; size: number; min: number; max: number; button: boolean }
export function joystickReports(collections: HIDCollectionInfo[], name: string) {
  const reports = new Map<number, Field[]>()
  const frame: Frame = { id: name + ' · HID', mode: 'radio', index: -1, axes: 0, buttons: 0, raw: {} }
  function addCollection(c: HIDCollectionInfo) {
    for (const r of c.inputReports ?? []) {
      const id = r.reportId ?? 0
      if (reports.has(id)) continue
      let offset = 0
      const fields: Field[] = []
      for (const item of r.items ?? []) {
        const size = item.reportSize ?? 0,
          count = item.reportCount ?? 0
        const min = item.logicalMinimum ?? 0,
          max = item.logicalMaximum ?? 2 ** size - 1
        if (
          !item.isConstant &&
          !item.isArray &&
          item.isAbsolute !== false &&
          size > 0 &&
          size <= 32 &&
          max > min
        ) {
          for (let i = 0; i < count; i++) {
            const usage = item.usages?.[i] ?? item.usageMinimum ?? item.usages?.[0] ?? 0
            const button = size === 1 || usage >>> 16 === 9
            const src: Source = button ? `b${frame.buttons++}` : `a${frame.axes++}`
            fields.push({ src, start: offset + i * size, size, min, max, button })
          }
        }
        offset += size * count
      }
      if (fields.length) reports.set(id, fields)
    }
    for (const child of c.children ?? []) addCollection(child)
  }
  for (const c of collections) if (c.usagePage === 1 && usages.includes(c.usage ?? 0)) addCollection(c)
  for (let i = 0; i < frame.axes; i++) frame.raw[`a${i}`] = 0
  for (let i = 0; i < frame.buttons; i++) frame.raw[`b${i}`] = 0
  const read = (id: number, data: DataView) => {
    for (const f of reports.get(id) ?? []) {
      if (f.start + f.size > data.byteLength * 8) continue
      let value = 0
      for (let bit = f.start + f.size - 1; bit >= f.start; bit--) {
        value = value * 2 + ((data.getUint8(bit >> 3) >> (bit % 8)) & 1)
      }
      if (f.min < 0 && value >= 2 ** (f.size - 1)) value -= 2 ** f.size
      const norm = clamp((value - f.min) / (f.max - f.min))
      frame.raw[f.src] = f.button ? norm : 2 * norm - 1
    }
  }
  return { frame, read }
}
export class DirectRadio {
  device?: HIDDevice
  current?: Frame
  async choose() {
    const [device] = await navigator.hid.requestDevice({
      filters: usages.map((usage) => ({ usagePage: 1, usage })),
    })
    if (!device) return
    const { frame, read } = joystickReports(device.collections, device.productName)
    if (!frame.axes && !frame.buttons)
      throw Error('No joystick channels found. Switch the radio to USB joystick mode.')
    if (!device.opened) await device.open()
    this.device = device
    device.oninputreport = (e) => {
      read(e.reportId, e.data)
      this.current = frame
    }
    navigator.hid.addEventListener('disconnect', this.disconnected)
  }
  private disconnected = (e: HIDConnectionEvent) => {
    if (e.device === this.device) this.close()
  }
  close() {
    const device = this.device
    if (!device) return
    navigator.hid.removeEventListener('disconnect', this.disconnected)
    device.oninputreport = null
    this.device = undefined
    this.current = undefined
    if (device.opened) void device.close().catch(() => {})
  }
}
