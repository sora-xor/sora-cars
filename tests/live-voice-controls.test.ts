import assert from 'node:assert/strict';
import test from 'node:test';
import { LiveVoiceControls, playVoice, saturation } from '../src/game/music-synth';

class Parameter {
  value = 1;
  events: number[] = [];
  setValueAtTime(_: number, t: number) { this.events.push(t); }
  linearRampToValueAtTime(_: number, t: number) { this.events.push(t); }
  setTargetAtTime(_: number, t: number) { this.events.push(t); }
  cancelScheduledValues(t: number) { this.events = this.events.filter(at => at < t); }
}
class Link {
  connected = false;
  connect(node: Link) { this.connected = true; return node; }
  disconnect() { this.connected = false; }
}
class Gain extends Link { gain = new Parameter(); }
class Filter extends Link {
  type = 'lowpass';
  frequency = new Parameter();
  Q = new Parameter();
}
class Pan extends Link { pan = new Parameter(); }
class Drive extends Link {
  assigned?: Float32Array;
  set curve(value: Float32Array) {
    assert.equal(this.assigned, undefined, 'the curve can be assigned only once');
    this.assigned = value;
  }
}
class Oscillator extends Link {
  frequency = new Parameter();
  detune = new Parameter();
  onended: (() => void) | null = null;
  start() {}
  stop() {}
}

test('live notes borrow controls only after disconnection and never borrow ringing filters or sources', t => {
  const names = { GainNode: Gain, WaveShaperNode: Drive, StereoPannerNode: Pan, BiquadFilterNode: Filter };
  for (const [name, value] of Object.entries(names)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const gains: Gain[] = [], drives: Drive[] = [], sources: Oscillator[] = [];
  const filters: Filter[] = [];
  let clock = 0;
  const context = {
    sampleRate: 48000,
    get currentTime() { return clock; },
    destination: new Link(),
    createGain() { const g = new Gain(); gains.push(g); return g; },
    createStereoPanner() { return new Pan(); },
    createWaveShaper() { const d = new Drive(); drives.push(d); return d; },
    createOscillator() { const o = new Oscillator(); sources.push(o); return o; },
    createBiquadFilter() { const f = new Filter(); filters.push(f); return f; },
  } as unknown as AudioContext;
  const controls = new LiveVoiceControls(context);
  const note = (at: number) => playVoice(context, new Link() as unknown as AudioNode, 'round-bass', 45, at, .25, .8, 19, controls);
  note(0); note(.1);
  assert.equal(gains.length, 6);
  assert.equal(drives.length, 2);
  sources[0]!.onended!();
  assert.equal(sources[0]!.onended, null);
  assert.ok(gains.slice(0, 3).every(g => !g.connected));
  assert.ok(gains.slice(3, 6).every(g => g.connected));
  assert.equal(gains[6]!.gain.value, 0, 'shared filter drain is muted');
  assert.deepEqual(filters[0]!.frequency.events, []);
  assert.equal(filters[0]!.frequency.value, 12000);
  clock = .099;
  note(1);
  assert.equal(gains.length, 7);
  assert.equal(drives.length, 2);
  assert.equal(filters.length, 6, 'future notes still need fresh filters while the audio clock is inside the settling window');
  clock = .101;
  assert.equal(controls.lowpass(), filters[0]);
  assert.equal(filters[0]!.connected, false);
  assert.equal(controls.lowpass(), filters[1]);
  assert.equal(sources.length, 6);
  assert.ok(gains.slice(0, 3).every(g => g.connected && g.gain.events.every(t => t >= 1)));
  sources[2]!.onended!(); sources[4]!.onended!();
  const other = controls.drive(1.3) as unknown as Drive;
  assert.equal(other.assigned, saturation(1.3));
  assert.equal(drives.length, 3);
  const pan = controls.pan(), gain = controls.gain();
  gain.gain.value = .45;
  gain.gain.setTargetAtTime(0, 10, .008);
  controls.release([pan, gain]);
  assert.equal(controls.pan(), pan);
  assert.equal(controls.gain(), gain);
  assert.equal(gain.gain.value, 1);
  assert.deepEqual((gain as unknown as Gain).gain.events, []);
  const burst = Array.from({length: 150}, () => controls.gain());
  controls.release(burst);
  const next = Array.from({length: 150}, () => controls.gain());
  assert.equal(next.filter(g => burst.includes(g)).length, 128);
  clock = 1;
  const banks = Array.from({length: 60}, () => controls.lowpass());
  const formant = context.createBiquadFilter();
  formant.type = 'bandpass';
  controls.release([formant, ...banks]);
  clock = 2;
  const available = Array.from({length: 60}, () => controls.lowpass());
  assert.ok(!available.includes(formant));
  assert.equal(available.filter(node => banks.includes(node)).length, 48);
});
