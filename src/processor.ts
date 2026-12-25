import { Synth } from './synth.ts'
declare const sampleRate: number
declare class AudioWorkletProcessor {
  port: MessagePort
}
declare function registerProcessor(name: string, node: typeof AudioWorkletProcessor): void

class Processor extends AudioWorkletProcessor {
  engine = new Synth(sampleRate)
  clock = 0
  constructor() {
    super()
    this.port.onmessage = ({ data }) => this.engine.command(data)
  }
  process(_: Float32Array[][], outputs: Float32Array[][]) {
    const [l, r] = outputs[0]
    this.engine.render(l, r)
    this.clock += l.length
    if (this.clock >= sampleRate / 60) {
      this.port.postMessage(this.engine.readMeter())
      this.clock = 0
    }
    return true
  }
}
registerProcessor('subflight', Processor)
