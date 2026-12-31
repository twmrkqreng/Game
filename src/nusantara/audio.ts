import { VehicleTypeId } from './types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private ambientTimer = 0;
  private sfxVol = 0.65;
  private musicVol = 0.35;
  private unlocked = false;
  private rainNoise: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol;
      this.musicGain.connect(this.masterGain);

      // Vehicle engine loop
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 280;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filt);
      filt.connect(this.engineGain);
      this.engineGain.connect(this.sfxGain);
      this.engineOsc.start();

      // Gentle ambient rain buffer (looped, controlled by rainGain)
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
      this.rainNoise = this.ctx.createBufferSource();
      this.rainNoise.buffer = buf;
      this.rainNoise.loop = true;
      const rFilt = this.ctx.createBiquadFilter();
      rFilt.type = 'bandpass';
      rFilt.frequency.value = 1100;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      this.rainNoise.connect(rFilt);
      rFilt.connect(this.rainGain);
      this.rainGain.connect(this.sfxGain);
      this.rainNoise.start();

      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = Math.max(0, Math.min(1, music));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    if (this.musicGain) this.musicGain.gain.value = this.musicVol;
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVol;
  }

  update(dt: number, inVehicle: boolean, speed: number, vehicleType: VehicleTypeId, isRaining: boolean, paused: boolean): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.rainGain) return;
    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      return;
    }
    const now = this.ctx.currentTime;
    if (inVehicle) {
      const base = vehicleType === 'sport' ? 92 : vehicleType === 'matic' || vehicleType === 'bebek' ? 76 : vehicleType === 'truk' || vehicleType === 'bus' ? 42 : vehicleType === 'perahu' ? 48 : 58;
      this.engineOsc.type = vehicleType === 'sport' ? 'sawtooth' : vehicleType === 'truk' || vehicleType === 'bus' ? 'triangle' : 'sawtooth';
      this.engineOsc.frequency.setTargetAtTime(base + Math.abs(speed) * 4.2, now, 0.08);
      this.engineGain.gain.setTargetAtTime(Math.min(0.14, 0.045 + Math.abs(speed) * 0.003), now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.1);
    }
    this.rainGain.gain.setTargetAtTime(isRaining ? 0.18 : 0, now, 0.35);

    // Subtle Nusantara pentatonic ambient chime melody
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0 && this.musicVol > 0.02) {
      this.ambientTimer = 2.6 + Math.random() * 2.2;
      this.playGamelanNote();
    }
  }

  private playGamelanNote(): void {
    if (!this.ctx || !this.musicGain) return;
    // Pelog/Slendro-inspired peaceful pentatonic frequencies
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
    const freq = scale[Math.floor(Math.random() * scale.length)];
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    o.connect(g);
    g.connect(this.musicGain);
    o.start(now);
    o.stop(now + 2.5);
  }

  playBeep(freq = 560, dur = 0.09, type: OscillatorType = 'sine', vol = 0.16): void {
    if (!this.ctx || !this.sfxGain || this.sfxVol <= 0.01) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  playHorn(vehicleType: VehicleTypeId): void {
    const f = vehicleType === 'bus' || vehicleType === 'truk' ? 210 : vehicleType === 'matic' || vehicleType === 'bebek' ? 520 : 380;
    this.playBeep(f, 0.24, 'square', 0.11);
    setTimeout(() => this.playBeep(f * 1.18, 0.2, 'square', 0.08), 60);
  }

  playCash(): void {
    this.playBeep(660, 0.08, 'triangle', 0.16);
    setTimeout(() => this.playBeep(880, 0.14, 'triangle', 0.16), 80);
  }

  playOrderRing(): void {
    this.playBeep(740, 0.11, 'sine', 0.18);
    setTimeout(() => this.playBeep(987, 0.14, 'sine', 0.18), 130);
    setTimeout(() => this.playBeep(1174, 0.2, 'sine', 0.18), 270);
  }

  playStep(running = false): void {
    const pitch = (running ? 145 : 115) * (0.92 + Math.random() * 0.16);
    this.playBeep(pitch, 0.045, 'triangle', running ? 0.07 : 0.045);
  }

  playDoor(): void {
    this.playBeep(240, 0.1, 'triangle', 0.1);
    setTimeout(() => this.playBeep(320, 0.08, 'triangle', 0.08), 90);
  }

  dispose(): void {
    try { this.engineOsc?.stop(); } catch {}
    try { this.rainNoise?.stop(); } catch {}
    try { this.ctx?.close(); } catch {}
  }
}
