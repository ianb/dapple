// The room's sound, made in Web Audio once the reader lights the lamp: a low
// drone that darkens and sours with the dread, a sea that swells, a heartbeat
// late on, a chant at the very end; and one-shots for the page's events.
/** One filtered noise burst: its filter, length in seconds, peak level, pan (-1..1) and optional end frequency. */
interface Burst {
  filterType: BiquadFilterType;
  freq: number;
  q: number;
  dur: number;
  level: number;
  pan: number;
  sweep?: number;
}

export class Sound {
  private readonly ctx = new AudioContext();
  private readonly master: GainNode;
  private readonly droneFilter: BiquadFilterNode;
  private readonly droneGain: GainNode;
  private readonly sourGain: GainNode;
  private readonly seaGain: GainNode;
  private readonly seaLfoAmt: GainNode;
  private readonly chantGain: GainNode;
  private readonly droneOscs: OscillatorNode[] = [];
  private readonly noise: AudioBuffer;
  private dread = 0;
  private nextBeat = 0;
  private nextSyllable = 0;
  private syllable = 0;
  private readonly vowels: BiquadFilterNode[] = [];
  /** A dark, damp room: everything placed in it is heard through this too. */
  private readonly room: ConvolverNode;
  private nextPresence = 0;

  constructor() {
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.gain.setTargetAtTime(0.9, c.currentTime, 1.5);
    this.master.connect(comp);

    // the room: a long, dark decay
    this.room = c.createConvolver();
    const len = c.sampleRate * 3.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2 * (i < 40 ? 0 : 1);
    }
    this.room.buffer = ir;
    const wet = c.createGain();
    wet.gain.value = 0.55;
    const darken = c.createBiquadFilter();
    darken.type = "lowpass";
    darken.frequency.value = 2400;
    this.room.connect(darken).connect(wet).connect(this.master);

    // brown noise, two seconds, looped wherever it is used
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }

    // drone
    this.droneFilter = c.createBiquadFilter();
    this.droneFilter.type = "lowpass";
    this.droneFilter.Q.value = 5;
    this.droneFilter.frequency.value = 180;
    this.droneGain = c.createGain();
    this.droneGain.gain.value = 0.05;
    this.droneFilter.connect(this.droneGain).connect(this.master);
    for (const [type, f] of [["sawtooth", 55], ["sawtooth", 55.35], ["sine", 27.5]] as const) this.droneOscs.push(this.osc({ type: type, freq: f }, this.droneFilter));
    const lfo = this.osc({ type: "sine", freq: 0.07 }, undefined);
    const lfoAmt = c.createGain();
    lfoAmt.gain.value = 70;
    lfo.connect(lfoAmt).connect(this.droneFilter.frequency);

    // sour intervals: a tritone and a minor second, under the drone
    this.sourGain = c.createGain();
    this.sourGain.gain.value = 0;
    const sourFilter = c.createBiquadFilter();
    sourFilter.type = "lowpass";
    sourFilter.frequency.value = 500;
    sourFilter.connect(this.sourGain).connect(this.master);
    this.osc({ type: "sawtooth", freq: 77.78 }, sourFilter);
    this.osc({ type: "sine", freq: 58.27 }, sourFilter);

    // the sea
    const sea = c.createBufferSource();
    sea.buffer = this.noise;
    sea.loop = true;
    const seaF = c.createBiquadFilter();
    seaF.type = "bandpass";
    seaF.frequency.value = 420;
    seaF.Q.value = 0.6;
    this.seaGain = c.createGain();
    this.seaGain.gain.value = 0;
    sea.connect(seaF).connect(this.seaGain).connect(this.master);
    sea.start();
    const swellLfo = this.osc({ type: "sine", freq: 0.085 }, undefined);
    this.seaLfoAmt = c.createGain();
    this.seaLfoAmt.gain.value = 0;
    swellLfo.connect(this.seaLfoAmt).connect(this.seaGain.gain);

    // the chant: buzzing voices through vowel filters, pulsed syllable by syllable
    this.chantGain = c.createGain();
    this.chantGain.gain.value = 0;
    this.chantGain.connect(this.master);
    for (const f of [700, 1150]) {
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = f;
      bp.Q.value = 9;
      bp.connect(this.chantGain);
      this.vowels.push(bp);
    }
    for (const f of [98, 98.6, 146.8, 73.4]) { const o = this.osc({ type: "sawtooth", freq: f }, undefined); for (const bp of this.vowels) o.connect(bp); }
  }

  /** Silence everything and release the audio device (the page is going away). */
  close(): void {
    void this.ctx.close();
  }

  private osc(wave: { type: OscillatorType; freq: number }, to: AudioNode | undefined): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = wave.type;
    o.frequency.value = wave.freq;
    if (to) o.connect(to);
    o.start();
    return o;
  }

  /** Called every frame with the dread, 0..1. */
  set(dread: number): void {
    this.dread = dread;
    const c = this.ctx, t = c.currentTime;
    this.droneFilter.frequency.setTargetAtTime(180 + dread * 650, t, 0.8);
    this.droneGain.gain.setTargetAtTime(0.05 + dread * 0.11, t, 0.8);
    this.sourGain.gain.setTargetAtTime(Math.max(0, dread - 0.45) * 0.16, t, 1.2);
    this.seaGain.gain.setTargetAtTime(0.01 + Math.max(0, dread - 0.3) * 0.12, t, 1.5);
    this.seaLfoAmt.gain.setTargetAtTime(Math.max(0, dread - 0.3) * 0.1, t, 1.5);
    // something is in the room: more often, and nearer, the further in
    if (t >= this.nextPresence && dread > 0.12) {
      const r = Math.random();
      if (r < 0.45) this.scuttle();
      else if (r < 0.65) this.knock();
      else if (r < 0.85 || dread < 0.6) this.drip();
      else this.breathe();
      this.nextPresence = t + (40 - dread * 30) * (0.5 + Math.random());
    }
    // heartbeat, faster as it goes on
    if (dread > 0.7 && t >= this.nextBeat) {
      this.thump(t + 0.02, 0.55);
      this.thump(t + 0.27, 0.35);
      this.nextBeat = t + 60 / (46 + (dread - 0.7) * 110);
    }
    // the chant: seven syllables and a breath, over and over
    if (dread > 0.9) {
      this.chantGain.gain.setTargetAtTime(Math.min(0.06, (dread - 0.9) * 0.6), t, 2);
      if (t >= this.nextSyllable) {
        const vowel = [[730, 1090], [300, 870], [570, 840], [270, 2290], [730, 1090], [440, 1020], [300, 870]][this.syllable % 7]!;
        for (const [i, bp] of this.vowels.entries()) bp.frequency.setTargetAtTime(vowel[i]!, t, 0.04);
        this.nextSyllable = t + (this.syllable % 7 === 6 ? 1.4 : 0.42);
        this.syllable++;
      }
    } else this.chantGain.gain.setTargetAtTime(0, t, 1);
  }

  private thump(at: number, level: number): void {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(62, at);
    o.frequency.exponentialRampToValueAtTime(34, at + 0.2);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level * this.dread, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    o.connect(g).connect(this.master);
    o.start(at);
    o.stop(at + 0.35);
  }

  private burst(b: Burst): GainNode {
    const { filterType, freq, q, dur, level, pan, sweep } = b;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 1 + Math.random();
    const f = c.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.linearRampToValueAtTime(sweep, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const p = this.place([pan * 3, 0, -1]);
    src.connect(f).connect(g).connect(p);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
    return g;
  }

  /** A point in the room around the listener (x right, y up, z behind), heard dry and in the room. */
  private place(at: [number, number, number], move?: { to: [number, number, number]; over: number }): PannerNode {
    const c = this.ctx, t = c.currentTime, p = c.createPanner();
    p.panningModel = "HRTF";
    p.distanceModel = "inverse";
    p.refDistance = 1;
    p.positionX.setValueAtTime(at[0], t);
    p.positionY.setValueAtTime(at[1], t);
    p.positionZ.setValueAtTime(at[2], t);
    if (move) {
      p.positionX.linearRampToValueAtTime(move.to[0], t + move.over);
      p.positionY.linearRampToValueAtTime(move.to[1], t + move.over);
      p.positionZ.linearRampToValueAtTime(move.to[2], t + move.over);
    }
    p.connect(this.master);
    p.connect(this.room);
    return p;
  }

  /** Something small crossing the room behind the walls: a run of tiny scrabbles that moves from one side to the other. */
  private scuttle(): void {
    const c = this.ctx, side = Math.random() < 0.5 ? -1 : 1, dur = 1.2 + Math.random() * 1.6;
    const p = this.place([side * 4, -0.5, Math.random() * 2 - 1], { to: [-side * 4, -0.5, Math.random() * 2 - 1], over: dur });
    const n = Math.floor(dur * (14 + Math.random() * 10));
    for (let i = 0; i < n; i++) {
      // in bursts, with stops, the way small feet go
      if (Math.random() < 0.15) continue;
      const at = c.currentTime + (i / n) * dur + Math.random() * 0.02;
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noise;
      src.playbackRate.value = 2 + Math.random() * 2;
      f.type = "bandpass";
      f.frequency.value = 2500 + Math.random() * 3000;
      f.Q.value = 3;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.5 + Math.random() * 0.4, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.03);
      src.connect(f).connect(g).connect(p);
      src.start(at, Math.random());
      src.stop(at + 0.05);
    }
  }

  /** A knock inside the wall, once or twice, on one side. */
  private knock(): void {
    const c = this.ctx, p = this.place([(Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3), 0.5, -1 + Math.random() * 3]);
    const times = Math.random() < 0.5 ? 1 : Math.random() < 0.6 ? 2 : 3;
    for (let i = 0; i < times; i++) {
      const at = c.currentTime + i * (0.35 + Math.random() * 0.25), o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(140, at);
      o.frequency.exponentialRampToValueAtTime(60, at + 0.08);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.7, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
      o.connect(g).connect(p);
      o.start(at);
      o.stop(at + 0.2);
    }
  }

  /** Water dripping somewhere off to one side, a few drops. */
  private drip(): void {
    const c = this.ctx, p = this.place([-3.5, -1, -2]);
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const at = c.currentTime + i * (0.9 + Math.random() * 0.8), o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(1400 + Math.random() * 500, at);
      o.frequency.exponentialRampToValueAtTime(700, at + 0.06);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.18, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
      o.connect(g).connect(p);
      o.start(at);
      o.stop(at + 0.15);
    }
  }

  /** Slow breathing, close, behind you. */
  private breathe(): void {
    const c = this.ctx, p = this.place([0.4, 0, 0.8]);
    for (let i = 0; i < 3; i++) {
      const at = c.currentTime + i * 4.2;
      for (const [start, dur, level, freq] of [[0, 1.8, 0.16, 500], [2, 1.2, 0.12, 380]] as const) {
        const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        src.buffer = this.noise;
        src.loop = true;
        src.playbackRate.value = 1.6;
        f.type = "bandpass";
        f.frequency.value = freq;
        f.Q.value = 0.9;
        g.gain.setValueAtTime(0, at + start);
        g.gain.linearRampToValueAtTime(level * this.dread, at + start + dur * 0.6);
        g.gain.linearRampToValueAtTime(0, at + start + dur);
        src.connect(f).connect(g).connect(p);
        src.start(at + start, Math.random());
        src.stop(at + start + dur + 0.1);
      }
    }
  }

  /** Paper tearing, close by. */
  tear(): void {
    const n = 18 + Math.floor(Math.random() * 14);
    for (let i = 0; i < n; i++) setTimeout(() => this.burst({ filterType: "bandpass", freq: 1800 + Math.random() * 2500, q: 1.5, dur: 0.02 + Math.random() * 0.04, level: 0.28, pan: -0.1 + Math.random() * 0.2 }), i * (18 + Math.random() * 30));
  }

  /** A breath of a whisper, somewhere to one side. */
  whisper(level?: number): void {
    this.burst({ filterType: "bandpass", freq: 1800 + Math.random() * 800, q: 2.5, dur: 0.9 + Math.random() * 0.6, level: 0.35 * (level ?? 1), pan: Math.random() * 2 - 1, sweep: 2600 + Math.random() * 1200 });
  }

  /** A pen scratching a few strokes. */
  scratch(): void {
    const n = 5 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) setTimeout(() => this.burst({ filterType: "highpass", freq: 3200, q: 1, dur: 0.04 + Math.random() * 0.05, level: 0.22, pan: -0.3 + Math.random() * 0.6 }), i * (60 + Math.random() * 70));
  }

  /** The floor moves: a deep swell, and the drone sags. */
  swell(): void {
    this.burst({ filterType: "lowpass", freq: 110, q: 1, dur: 3.6, level: 0.9, pan: 0 });
    const t = this.ctx.currentTime;
    for (const o of this.droneOscs) {
      o.detune.setTargetAtTime(-80, t, 0.8);
      o.detune.setTargetAtTime(0, t + 2.2, 1.2);
    }
  }
}
