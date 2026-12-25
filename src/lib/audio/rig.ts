/**
 * The mixing desk: tracks into effects into the master. Used live by the player and offline by the exporter,
 * so a downloaded file sounds the same as the page.
 */
import type { Note, Song, Track } from '../core/types';
import { clamp } from '../core/theory';
import type { Bank } from './bank';
import { makeRoom } from './drums';
import { PATCHES } from './patches';
import type { Timeline } from './timeline';

export interface Strip {
  track: Track;
  input: GainNode;
  filter: BiquadFilterNode;
  fader: GainNode;
  pan: StereoPannerNode;
  room: GainNode;
  chorus: GainNode;
  vib: GainNode | null;
  lfo: OscillatorNode | null;
  auto: { name: 'pan' | 'filter' | 'q'; i: number; pts: [number, number][] }[];
}
interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  end: number;
}

/** Filter position 0..1 to a cutoff. Abundant Music rests near 0.6, which should sound clear, not muffled. */
const filterHz = (v: number) => (v >= 0.995 ? 20000 : 120 * (16000 / 120) ** clamp(v, 0, 1) ** 0.6);
const faderGain = (v: number) => v ** 1.5;

const rooms = new Map<string, Float32Array<ArrayBuffer>[]>();

export class Rig {
  readonly master: GainNode;
  readonly out: AudioNode;
  private roomBus: GainNode;
  private chorusBus: GainNode;
  private convolver: ConvolverNode;
  private roomSize = -1;
  strips: Strip[] = [];
  private voices = new Set<Voice>();

  constructor(
    private ctx: BaseAudioContext,
    private bank: Bank,
    dest: AudioNode = ctx.destination,
  ) {
    const c = ctx;
    this.master = c.createGain();
    const glue = new DynamicsCompressorNode(c, { threshold: -16, knee: 14, ratio: 2.4, attack: 0.012, release: 0.22 });
    const guard = new DynamicsCompressorNode(c, { threshold: -3, knee: 2, ratio: 18, attack: 0.002, release: 0.09 });
    const trim = c.createGain();
    // Chrome's compressor adds its own make-up gain; this brings the result back under full scale.
    trim.gain.value = 0.72;
    const rumble = new BiquadFilterNode(c, { type: 'highpass', frequency: 26, Q: 0.6 });
    this.master.connect(rumble).connect(glue).connect(guard).connect(trim).connect(dest);
    this.out = trim;

    this.roomBus = c.createGain();
    this.convolver = c.createConvolver();
    this.convolver.normalize = false;
    const roomEq = new BiquadFilterNode(c, { type: 'highpass', frequency: 170, Q: 0.5 });
    const roomBack = c.createGain();
    roomBack.gain.value = 0.85;
    this.roomBus.connect(roomEq).connect(this.convolver).connect(roomBack).connect(this.master);

    this.chorusBus = c.createGain();
    for (const [delay, rate, side] of [[0.012, 0.63, -0.85], [0.017, 0.81, 0.85]] as const) {
      const d = new DelayNode(c, { delayTime: delay, maxDelayTime: 0.05 });
      const lfo = new OscillatorNode(c, { frequency: rate });
      const depth = new GainNode(c, { gain: 0.0032 });
      lfo.connect(depth).connect(d.delayTime);
      lfo.start();
      this.chorusBus.connect(d).connect(new StereoPannerNode(c, { pan: side })).connect(this.master);
    }
  }

  setRoom(size: number) {
    const s = Math.round(size * 20) / 20;
    if (s === this.roomSize) return;
    this.roomSize = s;
    const key = `${s}.${this.ctx.sampleRate}`;
    let ir = rooms.get(key);
    if (!ir) rooms.set(key, (ir = makeRoom(s, this.ctx.sampleRate)));
    const b = new AudioBuffer({ length: ir[0].length, numberOfChannels: 2, sampleRate: this.ctx.sampleRate });
    ir.forEach((x, i) => b.copyToChannel(x, i));
    this.convolver.buffer = b;
  }

  /** Builds a channel strip per track. Old strips fade out with their notes. */
  load(song: Song, only?: string) {
    const c = this.ctx;
    this.unload();
    this.setRoom(song.reverbSize);
    for (const track of song.tracks) {
      const input = c.createGain();
      const filter = new BiquadFilterNode(c, { type: 'lowpass', frequency: 20000, Q: 0.7 });
      const fader = c.createGain();
      const pan = new StereoPannerNode(c, { pan: clamp((track.pan - 0.5) * 1.7, -1, 1) });
      const room = c.createGain();
      const chorus = c.createGain();
      fader.gain.value = only && only !== track.id ? 0 : faderGain(track.vol);
      room.gain.value = track.reverb ** 1.1 * 0.5;
      chorus.gain.value = track.chorus * 0.7;
      input.connect(filter).connect(fader).connect(pan).connect(this.master);
      pan.connect(room).connect(this.roomBus);
      pan.connect(chorus).connect(this.chorusBus);
      const v = track.drums ? undefined : PATCHES[track.program]?.vib;
      let vib: GainNode | null = null;
      let lfo: OscillatorNode | null = null;
      if (v) {
        lfo = new OscillatorNode(c, { frequency: v[1] * (0.97 + 0.06 * ((track.program * 7) % 10) / 10) });
        vib = new GainNode(c, { gain: v[0] });
        lfo.connect(vib);
        lfo.start();
      }
      const auto = (['pan', 'filter', 'q'] as const).flatMap((name) => (track.auto?.[name]?.length ? [{ name, i: 0, pts: track.auto[name]! }] : []));
      this.strips.push({ track, input, filter, fader, pan, room, chorus, vib, lfo, auto });
    }
  }

  private unload(fade = 0.25) {
    const old = this.strips;
    this.strips = [];
    this.silence(fade);
    if (!old.length) return;
    const t = this.ctx.currentTime;
    for (const s of old) {
      s.lfo?.stop(t + fade + 0.3);
      if ('close' in this.ctx) setTimeout(() => [s.input, s.filter, s.fader, s.pan, s.room, s.chorus].forEach((n) => n.disconnect()), (fade + 0.4) * 1000);
    }
  }

  /** Live volume, pan and mute changes. */
  setLevels(gain: (t: Track) => { vol: number; pan: number }) {
    const t = this.ctx.currentTime;
    for (const s of this.strips) {
      const g = gain(s.track);
      s.fader.gain.setTargetAtTime(faderGain(g.vol), t, 0.02);
      if (!s.track.auto?.pan?.length) s.pan.pan.setTargetAtTime(clamp((g.pan - 0.5) * 1.7, -1, 1), t, 0.02);
    }
  }

  /** Puts moving controls where they should be at this beat. */
  seek(beat: number, at: number) {
    for (const s of this.strips) for (const a of s.auto) {
      let i = 0;
      while (i < a.pts.length && a.pts[i][0] <= beat) i++;
      const p = this.param(s, a.name);
      p.cancelScheduledValues(at);
      p.setValueAtTime(this.scale(a.name, a.pts[Math.max(0, i - 1)][1]), at);
      a.i = i;
    }
  }
  private param = (s: Strip, name: 'pan' | 'filter' | 'q') => (name === 'pan' ? s.pan.pan : name === 'filter' ? s.filter.frequency : s.filter.Q);
  private scale = (name: 'pan' | 'filter' | 'q', v: number) => (name === 'pan' ? clamp((v - 0.5) * 1.7, -1, 1) : name === 'filter' ? Math.min(this.ctx.sampleRate / 2.1, filterHz(v)) : 0.7 + 4 * clamp(v, 0, 1));

  /** Schedules control changes up to a beat. `when` turns beats into context time. */
  automate(to: number, when: (beat: number) => number) {
    for (const s of this.strips) for (const a of s.auto) {
      const p = this.param(s, a.name);
      while (a.i < a.pts.length && a.pts[a.i][0] < to) {
        p.setTargetAtTime(this.scale(a.name, a.pts[a.i][1]), Math.max(0, when(a.pts[a.i][0])), 0.02);
        a.i++;
      }
    }
  }

  play(s: Strip, n: Note, at: number, len: number) {
    const tone = this.bank.get(s.track, n.p);
    if (!tone) return;
    const c = this.ctx;
    const drum = !!s.track.drums;
    const patch = PATCHES[s.track.program];
    const src = new AudioBufferSourceNode(c, { buffer: tone.buffer, loop: tone.loop, playbackRate: drum ? 1 : 2 ** ((n.p - tone.root) / 12) });
    const gain = c.createGain();
    const loud = 0.04 + 0.96 * n.v ** 1.55;
    let end: number;
    if (drum) {
      gain.gain.value = loud;
      end = at + tone.buffer.duration;
      // A closed hat chokes an open one.
      if (n.p === 42 || n.p === 44) for (const v of this.voices) if ((v as { hat?: AudioNode }).hat === s.input && v.end > at) this.stop(v, at, 0.02);
    } else {
      const e = patch.env;
      const g = gain.gain;
      const sustain = loud * e.s;
      const hold = Math.max(len, 0.03);
      const a = Math.min(e.a * (1.25 - 0.5 * n.v), hold * 0.6 + 0.01);
      const r = e.r;
      g.setValueAtTime(0, at);
      g.linearRampToValueAtTime(loud, at + a);
      if (e.d && e.s < 1) g.setTargetAtTime(sustain, at + a, e.d / 2.5);
      // Work out the level at release by hand: browsers disagree on cancelAndHold.
      const x = Math.max(0, hold - a);
      const level = e.d && e.s < 1 ? sustain + (loud - sustain) * Math.exp(-x / (e.d / 2.5)) : loud;
      const off = at + Math.max(hold, a);
      g.setValueAtTime(level, off);
      g.setTargetAtTime(0, off, r / 4);
      end = off + r * 1.6;
      if (!tone.loop) end = Math.min(end, at + tone.buffer.duration / src.playbackRate.value);
    }
    let node: AudioNode = src;
    if (!drum && patch.cut) {
      const f0 = 440 * 2 ** ((n.p - 69) / 12);
      // Loud notes are brighter, and low notes keep some edge.
      const top = clamp(Math.max(f0, 160) * patch.cut * (0.28 + 0.95 * n.v), 300, c.sampleRate / 2.2);
      const f = new BiquadFilterNode(c, { type: 'lowpass', frequency: top, Q: 0.5 });
      if (patch.sweep) {
        const from = patch.sweep > 0 ? top * (1 - patch.sweep) : top;
        const to = patch.sweep > 0 ? top : top * (1 + patch.sweep);
        f.frequency.setValueAtTime(Math.max(80, from), at);
        f.frequency.setTargetAtTime(Math.max(80, to), at, (patch.sweepTime ?? 0.1) / 2);
      }
      node = node.connect(f);
    }
    node.connect(gain).connect(s.input);
    let vibGain: GainNode | null = null;
    if (s.vib && len > 0.22) {
      const delay = patch.vib![2];
      vibGain = c.createGain();
      vibGain.gain.setValueAtTime(delay ? 0 : 1, at);
      if (delay) vibGain.gain.setTargetAtTime(1, at + delay, 0.18);
      s.vib.connect(vibGain).connect(src.detune);
    }
    // Loops start at a random-looking but repeatable place, so repeated notes are not identical.
    const offset = tone.loop ? ((n.p * 0.137 + n.t * 0.618) % 1) * tone.buffer.duration : 0;
    src.start(at, offset);
    src.stop(end);
    const v: Voice & { hat?: AudioNode } = { src, gain, end };
    if (drum && n.p === 46) v.hat = s.input;
    this.voices.add(v);
    src.onended = () => {
      this.voices.delete(v);
      gain.disconnect();
      if (vibGain && s.vib) s.vib.disconnect(vibGain);
    };
  }

  private stop(v: Voice, at: number, fade: number) {
    v.gain.gain.cancelScheduledValues(at);
    v.gain.gain.setTargetAtTime(0, at, fade / 3);
    try {
      v.src.stop(at + fade * 2);
    } catch {
      /* already stopped */
    }
  }
  silence(fade = 0.05) {
    const t = this.ctx.currentTime;
    for (const v of this.voices) this.stop(v, t, fade);
  }
}

/** Schedules every note between two beats. Keeps its own place in each track. */
export class Sequencer {
  private at: number[];
  constructor(
    private rig: Rig,
    private line: Timeline,
    from: number,
  ) {
    this.at = rig.strips.map((s) => {
      let lo = 0;
      let hi = s.track.notes.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (s.track.notes[m].t < from - 1e-6) lo = m + 1;
        else hi = m;
      }
      return lo;
    });
  }
  /** `origin` is the context time of beat 0. */
  run(to: number, origin: number) {
    const when = (b: number) => origin + this.line.toSeconds(b);
    this.rig.automate(to, when);
    this.rig.strips.forEach((s, k) => {
      const notes = s.track.notes;
      while (this.at[k] < notes.length && notes[this.at[k]].t < to) {
        const n = notes[this.at[k]++];
        const a = when(n.t);
        this.rig.play(s, n, Math.max(0, a), when(n.t + n.d) - a);
      }
    });
  }
}
