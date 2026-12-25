import {
  createElement,
  Gamepad2,
  Maximize,
  Keyboard,
  SunMedium,
  ChevronDown,
  Play,
  Crosshair,
  Radio,
  AudioWaveform,
  Drum,
  Layers,
  Music2,
  Activity,
  Power,
  X,
  type IconNode,
} from 'lucide'
import { grooves, patches, scales, kits, fx } from './music.ts'

export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}
export function icon(shape: IconNode, size = 18) {
  return createElement(shape, { width: size, height: size, 'stroke-width': 1.8, 'aria-hidden': 'true' })
    .outerHTML
}
const keycaps = (list: string) => [...list].map((k) => `<kbd>${k}</kbd>`).join('')
const multiple = (n: number, markup: string) => markup.repeat(n)
const padSymbols = [
  'M1 23V7H7V23H10V7H16V23H19V7H25V23H28V7H34V23H37V7H43V23',
  'M1 6H8C23 6 15 24 32 24H42M1 12H7C16 12 14 24 22 24',
  'M1 24L10 23L18 20L26 15L35 5M26 5H35V14M3 19L10 18L18 15L25 10',
  'M2 15H10M14 7L17 11M22 1V9M30 7L27 11M34 15H42M14 23L17 19M22 21V29M30 23L27 19',
  'M2 23L26 13M9 26L27 16M30 11L42 6M31 6L34 2M35 12L41 14M26 8L26 4',
  'M2 13V17M7 9V21M12 5V25M17 11V19M22 7V23M27 2V28M32 8V22M37 11V19M42 14V16',
]
const fxNames = ['Stutter', 'Tape stop', 'Riser', 'Impact', 'Laser', 'Vox']
const fxColors = ['cyan', 'cyan', 'amber', 'lime', 'cyan', 'pink']
export const selectors = {
  kit: { title: 'Preset kit', names: kits.map((k) => k.name), glyph: Layers },
  groove: { title: 'Groove', names: grooves, glyph: Drum },
  patch: { title: 'Bass voice', names: patches, glyph: AudioWaveform },
  scale: { title: 'Scale', names: scales.map((s) => s.name), glyph: Music2 },
}
export type SelectName = keyof typeof selectors
function selector(name: string) {
  const { title, names, glyph } = selectors[name as SelectName]
  return `<div class="selector" id="bank-${name}">
    <label for="${name}">${title}</label>
    <div class="selectcase">${icon(glyph, 17)}
    <select id="${name}">${names.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select>
    ${icon(ChevronDown, 15)}</div></div>`
}
function axis(left: boolean) {
  const id = left ? 'left' : 'right'
  return `<section class="scope ${id}" aria-label="${left ? 'Pitch and energy' : 'Wobble and filth'} gimbal">
    <div class="scope-title"><h2>${icon(left ? Crosshair : Activity, 19)}${left ? 'Pitch' : 'Wobble'} <em>/</em> ${left ? 'Energy' : 'Filth'}</h2>
      <span class="caps">${keycaps(left ? 'WASD' : '←↑↓→')}</span></div>
    <div class="plot"><canvas id="${id}" tabindex="0" aria-label="${left ? 'A and D for pitch, W and S for energy' : 'Left and right for wobble, up and down for filth'}"></canvas></div>
    <div class="readings">
      <div>${left ? 'Note' : 'Rate'} <b id="${id}X"></b><span class="hz" id="${id}Hz"></span></div>
      <div><span id="${id}Label">${left ? 'Energy' : 'Filth'}</span> <b id="${id}Y"></b></div>
    </div></section>`
}
function dial(id: string, title: string, min: number, max: number) {
  return `<div id="${id}" tabindex="0" role="slider" aria-label="${title}" title="Drag or scroll for ${title.toLowerCase()}" aria-valuemin="${min}" aria-valuemax="${max}" class="dial"><div></div></div>`
}
export function render() {
  el('app').innerHTML = `
  <header>
    <div class="branding"><img src="${import.meta.env.BASE_URL}mark.svg" alt=""><h1>Subflight</h1><span>FPV Bass Instrument</span></div>
    <nav aria-label="Instrument tools">
      <button id="connect" aria-label="Controller" aria-expanded="false" aria-controls="mapping">${icon(Gamepad2, 20)}<span id="input-status">Controller</span>${icon(ChevronDown, 14)}</button>
      <button id="guide" aria-label="Controls" title="Playing guide and shortcuts" aria-expanded="false" aria-controls="help">${icon(Keyboard, 19)}<span>Controls</span></button>
      <i></i>
      <button id="dim" aria-label="Reduced visual intensity" title="Reduced visual intensity" aria-pressed="false">${icon(SunMedium, 20)}</button>
      <button id="full" aria-label="Enter fullscreen" title="Fullscreen">${icon(Maximize, 18)}</button>
    </nav>
  </header>
  <div id="mapping" class="drawer" hidden></div>
  <div id="help" class="drawer" hidden>
    <div class="drawer-title"><h2>${icon(Keyboard)} Playing guide</h2><button class="close" aria-label="Close guide">${icon(X)}</button></div>
    <div class="guide">
    <article><h3>First drop</h3><p>Press <kbd>Space</kbd> to start or stop. Drag either scope to play, or use both thumbs on touchscreens. The last position holds.</p><p>Push energy up for more bass. Sweep filth from sub to FM and slide across the grid to chop the rhythm.</p></article>
    <article><h3>Keyboard</h3><p><kbd>A</kbd> <kbd>D</kbd> Pitch · <kbd>W</kbd> <kbd>S</kbd> Energy<br><kbd>←</kbd> <kbd>→</kbd> Wobble · <kbd>↑</kbd> <kbd>↓</kbd> Filth</p><p>Hold <kbd>1</kbd> Stutter, <kbd>2</kbd> Stop or <kbd>3</kbd> Riser. Release to drop, or ride the two-bar build. Hit <kbd>4</kbd>–<kbd>6</kbd> for one-shots. <kbd>T</kbd> taps tempo.</p></article>
    <article><h3>Gamepad</h3><p>Press a button to connect. Start toggles the beat. Left stick sets pitch and bend, RT sets energy, right stick shapes wobble and filth.</p><p>Bumpers change bass. D-pad cycles grooves, kits and scales. A / B / X / Y play stutter, stop, impact and riser. LT fires laser, L3 fires vox.</p></article>
    <article><h3>FPV radio</h3><p>Connect USB in joystick mode. The default channel order is aileron, elevator, throttle, rudder. Left stick holds pitch and energy. Right controls wobble and filth.</p><p>Open Controller to see every channel, bind switches and set ranges. Tap the instrument once to enable browser audio.</p></article>
    </div>
  </div>
  <div role="status" id="notice" hidden></div>
  <div class="chassis">
    <section class="transport" aria-label="Beat and output">
      <button id="arm" aria-keyshortcuts="Space" aria-pressed="false">${icon(Play, 19)}<span>Arm beat</span><kbd>Space</kbd></button>
      <div class="tempo">${dial('tempo', 'Tempo', 80, 200)}
        <div class="bpm"><strong id="bpm" title="Drag to change tempo"></strong><span>BPM</span></div>
        <button id="tap" title="Tap tempo (T)">Tap</button>
      </div>
      <div class="phase">
        <div class="phase-text"><span>Bar <b id="bar">01</b> / 04</span>
          <div id="hits"><span>Kick</span><span>Snare</span><span>Hat</span></div>
        </div>
        <div id="steps">${multiple(4, '<div>' + multiple(4, '<i></i>') + '</div>')}</div>
      </div>
      <div class="master">
        <div class="levels"><div class="phase-text"><span>Master</span><b id="peak">−∞ dB</b></div>
        <div id="meter"><i></i></div></div>
        ${dial('volume', 'Master volume', 0, 100)}
      </div>
    </section>
    <div class="display">
      ${axis(true)}
      <section class="core" aria-label="Bass core oscilloscope">
        <canvas id="core"></canvas>
        <h2><i></i>Bass Core<i></i></h2>
        <div class="state"><span id="state">Standby</span><div id="tension"></div></div>
      </section>
      ${axis(false)}
      ${multiple(4, '<i class="screw"></i>')}
    </div>
    <section class="bank" aria-label="Sound and tuning">
      ${Object.keys(selectors).map(selector).join('')}
      <div class="toggles">
        <button id="lock" role="switch" aria-checked="true"><i></i>Scale lock</button>
        <button id="sync" role="switch" aria-checked="true"><i></i>Rate sync</button>
      </div>
    </section>
    <section class="pads" aria-label="Performance pads">
      <div class="legend"><span>Performance FX</span><small>Hold</small></div>
      <div class="legend"><span>One-shots</span><small>Tap</small></div>
      ${fx
        .map(
          (
            f,
            i,
          ) => `<button id="${f}" style="--accent:var(--${fxColors[i]})" aria-keyshortcuts="${i + 1}" aria-label="${fxNames[i]}">
        <kbd>${i + 1}</kbd><svg viewBox="0 0 44 30" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4"><path d="${padSymbols[i]}"/></svg><span>${fxNames[i]}</span>
      </button>`,
        )
        .join('')}
    </section>
    <footer><span id="signal">${icon(Radio, 15)} <b>Local input</b></span><div class="slots"></div><span>${icon(Power, 13)} <b id="audio-state">Audio idle</b></span></footer>
  </div>`
}
