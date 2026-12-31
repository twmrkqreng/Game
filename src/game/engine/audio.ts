const R = (a = 1, b = 0) => b + Math.random() * (a - b);

export class SurvivalAudio {
  private ctx: AudioContext | null = null;
  private nb: AudioBuffer | null = null;
  private sfxG: GainNode | null = null;
  private ambG: GainNode | null = null;
  private musicG: GainNode | null = null;
  private riverG: GainNode | null = null;
  private seaG: GainNode | null = null;
  private fireG: GainNode | null = null;
  private cricketG: GainNode | null = null;
  private rainG: GainNode | null = null;
  private windG: GainNode | null = null;
  private birdTimer = 3.5;
  private padTimer = 1.0;
  private sfxVol = 0.8;
  private ambVol = 0.7;

  public init(): void {
    const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (!this.ctx && ua && !ua.hasBeenActive) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        if (!ua || ua.hasBeenActive) this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.sfxG = this.ctx.createGain();
    this.ambG = this.ctx.createGain();
    this.musicG = this.ctx.createGain();
    this.sfxG.connect(this.ctx.destination);
    this.ambG.connect(this.ctx.destination);
    this.musicG.connect(this.ambG);
    this.musicG.gain.value = 0.08;

    this.nb = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = this.nb.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = R(1, -1);

    const makeLoop = (freq: number, type: BiquadFilterType) => {
      const s = this.ctx!.createBufferSource();
      const bq = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      s.buffer = this.nb;
      s.loop = true;
      bq.type = type;
      bq.frequency.value = freq;
      g.gain.value = 0;
      s.connect(bq).connect(g).connect(this.ambG!);
      s.start();
      return g;
    };

    this.riverG = makeLoop(640, 'lowpass');
    this.seaG = makeLoop(320, 'lowpass');
    this.fireG = makeLoop(2400, 'highpass');
    this.cricketG = makeLoop(4600, 'bandpass');
    this.rainG = makeLoop(1850, 'lowpass');
    this.windG = makeLoop(400, 'bandpass');
    this.setVolumes(this.sfxVol, this.ambVol);
  }

  public setVolumes(sfx: number, amb: number): void {
    this.sfxVol = sfx;
    this.ambVol = amb;
    if (this.sfxG) this.sfxG.gain.value = sfx;
    if (this.ambG) this.ambG.gain.value = amb;
  }

  public silenceAmbience(): void {
    if (!this.ctx) return;
    [this.riverG, this.seaG, this.fireG, this.cricketG, this.rainG, this.windG].forEach((g) => {
      if (g) g.gain.value = 0;
    });
  }

  public snd(
    freq: number,
    dur = 0.15,
    vol = 0.4,
    type: BiquadFilterType = 'bandpass',
  ): void {
    if (!this.ctx || !this.nb || !this.sfxG) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    const b = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    s.buffer = this.nb;
    b.type = type;
    b.frequency.value = freq * R(1.08, 0.92);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(b).connect(g).connect(this.sfxG);
    s.start(t, R(1), dur);
  }

  public tone(
    freq: number,
    dur = 0.18,
    endFreq = 40,
    type: OscillatorType = 'triangle',
    vol = 0.5,
  ): void {
    if (!this.ctx || !this.sfxG) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfxG);
    o.start(t);
    o.stop(t + dur);
  }

  public playThunder(): void {
    if (!this.ctx || !this.nb || !this.sfxG) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    const lp = this.ctx.createBiquadFilter();
    const gn = this.ctx.createGain();
    s.buffer = this.nb;
    s.loop = true;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, t);
    lp.frequency.exponentialRampToValueAtTime(52, t + 3.0);
    gn.gain.setValueAtTime(0.001, t);
    gn.gain.linearRampToValueAtTime(0.55, t + 0.14);
    gn.gain.exponentialRampToValueAtTime(0.24, t + 1.0);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 3.2);
    s.connect(lp).connect(gn).connect(this.sfxG);
    s.start(t, R(1), 3.3);
    this.tone(62, 1.25, 28, 'sawtooth', 0.25);
  }

  public playHiss(): void {
    if (!this.ctx || !this.nb || !this.sfxG) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    const hp = this.ctx.createBiquadFilter();
    const gn = this.ctx.createGain();
    s.buffer = this.nb;
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3400, t);
    gn.gain.setValueAtTime(0.001, t);
    gn.gain.linearRampToValueAtTime(0.22, t + 0.06);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    s.connect(hp).connect(gn).connect(this.sfxG);
    s.start(t, R(1), 0.48);
  }

  public playBreathGroan(heavy = false): void {
    if (!this.ctx || !this.nb || !this.sfxG) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    const bp = this.ctx.createBiquadFilter();
    const gn = this.ctx.createGain();
    s.buffer = this.nb;
    bp.type = 'bandpass';
    bp.Q.value = 2.1;
    bp.frequency.setValueAtTime(heavy ? 520 : 640, t);
    bp.frequency.linearRampToValueAtTime(heavy ? 380 : 460, t + 0.58);
    gn.gain.setValueAtTime(0.001, t);
    gn.gain.linearRampToValueAtTime(heavy ? 0.18 : 0.12, t + 0.16);
    gn.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.68 : 0.52));
    s.connect(bp).connect(gn).connect(this.sfxG);
    s.start(t, R(1), 0.72);
  }

  public playGurgle(): void {
    [0, 180, 380].forEach((d) =>
      setTimeout(() => this.tone(R(250, 150), 0.2, 60, 'sawtooth', 0.4), d),
    );
  }

  public playGunShot(): void {
    this.snd(190, 0.28, 0.85, 'lowpass');
    this.snd(2200, 0.08, 0.65, 'highpass');
    this.tone(150, 0.18, 32, 'sawtooth', 0.65);
  }

  public playBirdChirp(): void {
    if (!this.ctx || !this.ambG) return;
    const t = this.ctx.currentTime;
    const notes = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < notes; i++) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const baseF = R(3200, 1950);
      o.type = 'sine';
      const st = t + i * 0.14;
      o.frequency.setValueAtTime(baseF, st);
      o.frequency.exponentialRampToValueAtTime(baseF * R(1.38, 1.15), st + 0.06);
      o.frequency.exponentialRampToValueAtTime(baseF * 0.88, st + 0.11);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.045, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.12);
      o.connect(g).connect(this.ambG);
      o.start(st);
      o.stop(st + 0.13);
    }
  }

  public playSurvivalChord(night: boolean): void {
    if (!this.ctx || !this.musicG) return;
    const t = this.ctx.currentTime;
    const roots = night ? [110, 130.81, 146.83] : [130.81, 164.81, 196.0];
    const r = roots[Math.floor(Math.random() * roots.length)];
    [r, r * 1.5, r * 1.189].forEach((freq, i) => {
      const o = this.ctx!.createOscillator();
      const lp = this.ctx!.createBiquadFilter();
      const g = this.ctx!.createGain();
      o.type = i === 0 ? 'sine' : 'triangle';
      o.frequency.value = freq;
      lp.type = 'lowpass';
      lp.frequency.value = night ? 340 : 480;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.06, t + 2.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 9.5);
      o.connect(lp).connect(g).connect(this.musicG!);
      o.start(t);
      o.stop(t + 9.8);
    });
  }

  public updateAmbience(
    dt: number,
    now: number,
    opts: {
      riverLevel: number;
      seaLevel: number;
      fireLevel: number;
      rainAmt: number;
      windAmt: number;
      clock: number;
      isBase: boolean;
      sleeping: boolean;
    },
  ): void {
    if (!this.ctx) return;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, t);
    const isNight = opts.clock > 18.5 || opts.clock < 5.5;
    if (this.riverG) this.riverG.gain.value = lerp(this.riverG.gain.value, opts.riverLevel, dt * 3);
    if (this.seaG) this.seaG.gain.value = lerp(this.seaG.gain.value, opts.seaLevel, dt * 3);
    if (this.fireG) this.fireG.gain.value = opts.fireLevel * Math.random() * 0.15;
    if (this.cricketG) {
      const tgt = opts.sleeping ? 0.085 : isNight ? 0.045 * (1 - opts.rainAmt * 0.7) * (Math.sin(now * 40) > 0 ? 1 : 0.25) : 0;
      this.cricketG.gain.value = tgt;
    }
    if (this.rainG) this.rainG.gain.value = lerp(this.rainG.gain.value, opts.rainAmt * 0.3, dt * 2.5);
    if (this.windG) {
      const tgt = opts.sleeping ? 0.09 : (0.04 + opts.windAmt * 0.18) * (opts.isBase ? 1 : 0.5);
      this.windG.gain.value = lerp(this.windG.gain.value, tgt, dt * 2);
    }

    // Tropical birds during daytime
    if (!opts.sleeping && opts.isBase && !isNight && opts.rainAmt < 0.3) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = R(9.5, 4.0);
        this.playBirdChirp();
      }
    }

    // Subtle atmospheric survival music pad
    if (!opts.sleeping) {
      this.padTimer -= dt;
      if (this.padTimer <= 0) {
        this.padTimer = R(18, 12);
        this.playSurvivalChord(isNight);
      }
    }
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
