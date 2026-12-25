import processorURL from './processor.ts?worker&url'
import type { Command, Meter, Settings } from './music.ts'

export class AudioRack {
  failed = false
  private ctx?: AudioContext
  private node?: AudioWorkletNode
  private loading?: Promise<void>
  private queue: Command[] = []
  private analyser?: AnalyserNode
  trace = new Float32Array(1024)
  onMeter: (m: Meter) => void = () => {}
  onError: (reason: string) => void = () => {}
  get ready() {
    return this.ctx?.state === 'running'
  }
  unlock() {
    if (this.ready && this.loading) return
    try {
      this.failed = false
      const ctx = (this.ctx ??= new AudioContext({ latencyHint: 'interactive' }))
      if (!ctx.audioWorklet) throw Error('Open on HTTPS or localhost to enable audio.')
      if (ctx.state !== 'running')
        void ctx.resume().catch(() => this.onError('Tap Arm beat to resume audio.'))
      this.loading ??= this.setup(ctx).catch((error) => {
        this.loading = undefined
        this.queue = []
        this.onError('Audio unavailable. ' + error.message)
      })
    } catch (e) {
      this.failed = true
      this.onError((e as Error).message)
    }
  }
  private async setup(ctx: AudioContext) {
    await ctx.audioWorklet.addModule(processorURL)
    this.node = new AudioWorkletNode(ctx, 'subflight', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    })
    this.node.port.onmessage = ({ data }) => this.onMeter(data)
    this.node.onprocessorerror = () => this.onError('Audio stopped. Reload to restart the engine.')
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = this.trace.length
    this.node.connect(this.analyser).connect(ctx.destination)
    for (const message of this.queue) this.send(message)
    this.queue = []
  }
  scope() {
    this.analyser?.getFloatTimeDomainData(this.trace)
    return this.trace
  }
  send(message: Command) {
    if (this.node) this.node.port.postMessage(message)
    else if (this.loading) this.queue.push(message)
  }
  update(settings: Settings) {
    this.send({ settings: { ...settings } })
  }
}
