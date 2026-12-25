/** Live playback: play, pause, seek, loop, and swapping the song under the playhead while it runs. */
import type { Song, Track } from '../core/types';
import { Bank } from './bank';
import { Rig, Sequencer } from './rig';
import { Timeline } from './timeline';

export interface PlayerState {
  playing: boolean;
  /** Still making instruments. 0..1 */ loading: number | null;
}
type Levels = (t: Track) => { vol: number; pan: number };

const LEAD = 0.12;

export const bank = new Bank();

export class Player {
  private ctx: AudioContext | null = null;
  private rig: Rig | null = null;
  private seq: Sequencer | null = null;
  private line = new Timeline([]);
  private song: Song | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  /** Context time at which beat 0 would have sounded. */ private origin = 0;
  private resting = 0;
  private levels: Levels = (t) => ({ vol: t.vol, pan: t.pan });
  private ticket = 0;
  private volume = 0.9;
  playing = false;
  loop: [number, number] | null = null;
  repeat = false;
  analyser: AnalyserNode | null = null;
  onstate: (s: PlayerState) => void = () => {};
  onend: () => void = () => {};

  private setup() {
    if (this.ctx) return;
    this.ctx = new AudioContext({ latencyHint: 'playback' });
    const vol = this.ctx.createGain();
    vol.gain.value = this.volume;
    this.analyser = new AnalyserNode(this.ctx, { fftSize: 2048, smoothingTimeConstant: 0.75 });
    vol.connect(this.analyser);
    vol.connect(this.ctx.destination);
    this.rig = new Rig(this.ctx, bank, vol);
    this.volumeNode = vol;
  }
  private volumeNode: GainNode | null = null;

  setVolume(v: number) {
    this.volume = v;
    if (this.volumeNode) this.volumeNode.gain.setTargetAtTime(v, this.ctx!.currentTime, 0.02);
  }

  /** The beat being heard right now. */
  get position(): number {
    if (!this.playing || !this.ctx) return this.resting;
    const lag = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    const beat = this.line.toBeats(Math.max(0, this.ctx.currentTime - lag - this.origin));
    return Math.min(this.song?.len ?? 0, Math.max(this.resting, beat));
  }
  get length() {
    return this.song?.len ?? 0;
  }
  seconds(beat: number) {
    return this.line.toSeconds(beat);
  }
  bpm(beat: number) {
    return this.line.bpmAt(beat);
  }

  /** Replaces the song. When playing, the music carries on from the same beat with the new notes. */
  async setSong(song: Song | null, levels?: Levels) {
    if (levels) this.levels = levels;
    const at = this.position;
    const ticket = ++this.ticket;
    if (!song) {
      this.stop();
      this.song = null;
      return;
    }
    if (this.playing) {
      await bank.prepare(song, at, at + 8);
      if (ticket !== this.ticket) return;
      if (this.playing) {
        const now = this.position;
        this.song = song;
        this.line = new Timeline(song.timing.tempo);
        this.start(now < song.len ? now : 0);
        return;
      }
    }
    this.song = song;
    this.line = new Timeline(song.timing.tempo);
    this.resting = Math.min(this.resting, song.len);
    // Get a head start on the instruments so pressing play is instant.
    void bank.prepare(song, this.resting, this.resting + 16);
  }

  setLevels(levels: Levels) {
    this.levels = levels;
    this.rig?.setLevels(levels);
  }

  async play(from = this.resting) {
    if (!this.song) return;
    this.setup();
    const ctx = this.ctx!;
    if (ctx.state !== 'running') void ctx.resume();
    const ticket = ++this.ticket;
    const song = this.song;
    this.onstate({ playing: true, loading: 0 });
    await bank.prepare(song, from, from + 12, (d, n) => ticket === this.ticket && this.onstate({ playing: true, loading: d / n }));
    if (ticket !== this.ticket) return;
    this.start(from >= song.len - 0.01 ? 0 : from);
    this.onstate({ playing: true, loading: null });
  }

  private start(beat: number) {
    const ctx = this.ctx!;
    const rig = this.rig!;
    clearInterval(this.timer);
    this.playing = true;
    this.resting = beat;
    rig.load(this.song!);
    rig.setLevels(this.levels);
    const t = ctx.currentTime + 0.06;
    this.origin = t - this.line.toSeconds(beat);
    rig.seek(beat, t);
    this.seq = new Sequencer(rig, this.line, beat);
    this.tick();
    this.timer = setInterval(() => this.tick(), 25);
  }

  private tick() {
    const ctx = this.ctx!;
    const song = this.song!;
    // Hidden tabs only get to run about once a second, so work further ahead there.
    const ahead = document.hidden ? 2.4 : LEAD;
    const end = this.loop && this.loop[1] <= song.len && this.position < this.loop[1] + 0.01 ? this.loop[1] : song.len;
    const to = this.line.toBeats(ctx.currentTime + ahead - this.origin);
    this.seq!.run(Math.min(to, end), this.origin);
    if (to < end) return;
    const over = this.origin + this.line.toSeconds(end);
    const looping = this.loop && end === this.loop[1];
    if (looping || this.repeat) {
      // Line up the next pass so it starts exactly when this one ends.
      if (ctx.currentTime + 0.05 < over && !document.hidden) return;
      const back = looping ? this.loop![0] : 0;
      this.origin = over - this.line.toSeconds(back);
      this.resting = back;
      this.rig!.seek(back, over);
      this.seq = new Sequencer(this.rig!, this.line, back);
      this.seq.run(this.line.toBeats(ctx.currentTime + ahead - this.origin), this.origin);
    } else if (ctx.currentTime > over + 0.3) {
      this.halt(0);
      this.onend();
    }
  }

  private halt(at: number) {
    clearInterval(this.timer);
    this.playing = false;
    this.resting = at;
    this.ticket++;
    this.onstate({ playing: false, loading: null });
  }
  pause() {
    const at = this.position;
    this.rig?.silence();
    this.halt(at);
  }
  stop() {
    this.rig?.silence();
    this.halt(0);
  }
  seek(beat: number) {
    const b = Math.max(0, Math.min(beat, this.length));
    if (this.playing) void this.play(b);
    else {
      this.resting = b;
      if (this.song) void bank.prepare(this.song, b, b + 12);
    }
  }

  /** Current loudness 0..1, for meters. */
  level(): number {
    if (!this.analyser || !this.playing) return 0;
    const x = new Float32Array(512);
    this.analyser.getFloatTimeDomainData(x);
    return Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length);
  }
}
