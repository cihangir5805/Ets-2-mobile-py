import { TRUCK_FLEET, TruckSoundProfile } from './trucks';

export class TruckAudioEngine {
  private ctx: AudioContext | null = null;
  private bankAOsc: OscillatorNode | null = null;
  private bankBOsc: OscillatorNode | null = null;
  private subBassOsc: OscillatorNode | null = null;
  private exhaustOsc: OscillatorNode | null = null;
  private cylinderLfo: OscillatorNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private roadNoiseNode: AudioBufferSourceNode | null = null;
  private engineGain: GainNode | null = null;
  private exhaustGain: GainNode | null = null;
  private roadGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private muted = false;
  private lastBlinkerTick = 0;
  private lastPurgeSec = 0;
  private profile: TruckSoundProfile = TRUCK_FLEET[0].sound;

  public setProfile(profile: TruckSoundProfile) {
    this.profile = profile;
    if (this.shaper) {
      this.shaper.curve = this.makeSaturationCurve(profile.saturation);
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.exhaustGain) this.exhaustGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.roadGain) this.roadGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  public isMuted() {
    return this.muted;
  }

  private makeSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
    const buf = new ArrayBuffer(256 * 4);
    const curve = new Float32Array(buf);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
  }

  private createNoiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      data[i] = Math.max(-1, Math.min(1, last * 2.8));
    }
    return buf;
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.shaper = this.ctx.createWaveShaper();
      this.shaper.curve = this.makeSaturationCurve(this.profile.saturation);

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = this.profile.filterBaseHz;
      this.filter.Q.value = 2.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      // Cross-plane V8 / Heavy Diesel dual firing banks (NO high-pitched turbo whistle!)
      this.bankAOsc = this.ctx.createOscillator();
      this.bankAOsc.type = 'sawtooth';
      this.bankAOsc.frequency.value = this.profile.baseHz;

      this.bankBOsc = this.ctx.createOscillator();
      this.bankBOsc.type = 'sawtooth';
      this.bankBOsc.frequency.value = this.profile.baseHz + this.profile.bankDetuneHz;

      this.subBassOsc = this.ctx.createOscillator();
      this.subBassOsc.type = 'triangle';
      this.subBassOsc.frequency.value = this.profile.baseHz * this.profile.subRatio;

      // Cylinder firing chop modulator (gives V8 "pır-pır-güm" idle burble & roar)
      this.cylinderLfo = this.ctx.createOscillator();
      this.cylinderLfo.type = 'sine';
      this.cylinderLfo.frequency.value = 16;
      const lfoDepth = this.ctx.createGain();
      lfoDepth.gain.value = 62;
      this.cylinderLfo.connect(lfoDepth);
      lfoDepth.connect(this.filter.frequency);

      const bankBGain = this.ctx.createGain();
      bankBGain.gain.value = 0.72;

      this.bankAOsc.connect(this.shaper);
      this.bankBOsc.connect(bankBGain);
      bankBGain.connect(this.shaper);
      this.subBassOsc.connect(this.shaper);
      this.shaper.connect(this.filter);
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      // Deep open-pipe exhaust bass resonance & engine brake rumble
      this.exhaustGain = this.ctx.createGain();
      this.exhaustGain.gain.value = 0;
      this.exhaustOsc = this.ctx.createOscillator();
      this.exhaustOsc.type = 'sawtooth';
      this.exhaustOsc.frequency.value = this.profile.baseHz * this.profile.exhaustRatio;
      const exhaustFilter = this.ctx.createBiquadFilter();
      exhaustFilter.type = 'lowpass';
      exhaustFilter.frequency.value = 185;
      exhaustFilter.Q.value = 1.9;
      this.exhaustOsc.connect(exhaustFilter);
      exhaustFilter.connect(this.exhaustGain);
      this.exhaustGain.connect(this.ctx.destination);

      // Highway tire & wind rumble
      const noiseBuf = this.createNoiseBuffer(2.0);
      if (noiseBuf) {
        this.roadNoiseNode = this.ctx.createBufferSource();
        this.roadNoiseNode.buffer = noiseBuf;
        this.roadNoiseNode.loop = true;
        const roadFilter = this.ctx.createBiquadFilter();
        roadFilter.type = 'lowpass';
        roadFilter.frequency.value = 300;
        this.roadGain = this.ctx.createGain();
        this.roadGain.gain.value = 0;
        this.roadNoiseNode.connect(roadFilter);
        roadFilter.connect(this.roadGain);
        this.roadGain.connect(this.ctx.destination);
        this.roadNoiseNode.start();
      }

      this.bankAOsc.start();
      this.bankBOsc.start();
      this.subBassOsc.start();
      this.cylinderLfo.start();
      this.exhaustOsc.start();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public update(
    rpm: number,
    _turboBar: number,
    engineRunning: boolean,
    blinkerActive: boolean,
    throttle = 0,
    speedKmh = 0,
    brake = 0,
    inGear = false,
  ) {
    if (
      !this.ctx ||
      !this.bankAOsc ||
      !this.bankBOsc ||
      !this.subBassOsc ||
      !this.cylinderLfo ||
      !this.exhaustOsc ||
      !this.engineGain ||
      !this.exhaustGain ||
      !this.filter
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (this.muted || !engineRunning) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.exhaustGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.roadGain) this.roadGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const p = this.profile;
    const rpmNorm = Math.max(0, Math.min(1, rpm / 2450));
    const thr = Math.max(0, Math.min(1, throttle));
    const mainHz = p.baseHz + rpmNorm * (p.maxHz - p.baseHz);

    this.bankAOsc.frequency.setTargetAtTime(mainHz, now, 0.04);
    this.bankBOsc.frequency.setTargetAtTime(mainHz + p.bankDetuneHz * (1 + rpmNorm * 0.4), now, 0.04);
    this.subBassOsc.frequency.setTargetAtTime(mainHz * p.subRatio, now, 0.04);
    this.cylinderLfo.frequency.setTargetAtTime((Math.max(450, rpm) / 60) * p.lfoMult, now, 0.04);
    this.exhaustOsc.frequency.setTargetAtTime(mainHz * p.exhaustRatio, now, 0.05);

    const jakeBrakeLoad = brake > 0.2 && inGear && rpm > 1000 && thr < 0.1 ? 0.075 : 0;
    this.filter.frequency.setTargetAtTime(
      p.filterBaseHz + rpmNorm * p.filterSpanHz + thr * 240 + jakeBrakeLoad * 750,
      now,
      0.05,
    );
    this.engineGain.gain.setTargetAtTime(
      p.rumbleGain * 0.65 + rpmNorm * p.rumbleGain * 0.75 + thr * 0.05,
      now,
      0.05,
    );
    this.exhaustGain.gain.setTargetAtTime(
      (p.engineType === 'v8' ? 0.045 : 0.025) + thr * 0.065 + rpmNorm * 0.03 + jakeBrakeLoad,
      now,
      0.05,
    );

    if (this.roadGain) {
      const roadNorm = Math.min(1, speedKmh / 100);
      this.roadGain.gain.setTargetAtTime(roadNorm * 0.055, now, 0.08);
    }

    if (now - this.lastPurgeSec > 24) {
      this.lastPurgeSec = now;
      this.playAirDryerPurge();
    }

    if (blinkerActive && now - this.lastBlinkerTick > 0.42) {
      this.lastBlinkerTick = now;
      this.playClick(880, 0.02);
    }
  }

  private playAirDryerPurge() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(0.14);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  public playStarterCrank() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const p = this.profile;

    this.playClick(540, 0.028);
    const crankOffsets = [0.04, 0.19, 0.34];
    for (const offset of crankOffsets) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(p.baseHz * 2.1, now + offset);
      osc.frequency.linearRampToValueAtTime(p.baseHz * 1.15, now + offset + 0.12);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.10, now + offset + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.002, now + offset + 0.13);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    }

    // Deep V8 / I6 ignition catch bark
    const catchOsc = this.ctx.createOscillator();
    const catchGain = this.ctx.createGain();
    const catchFilter = this.ctx.createBiquadFilter();
    catchFilter.type = 'lowpass';
    catchFilter.frequency.value = 280;
    catchOsc.type = 'sawtooth';
    catchOsc.frequency.setValueAtTime(p.baseHz * 1.4, now + 0.45);
    catchOsc.frequency.exponentialRampToValueAtTime(p.baseHz * 3.1, now + 0.62);
    catchOsc.frequency.exponentialRampToValueAtTime(p.baseHz * 1.1, now + 1.04);
    catchGain.gain.setValueAtTime(0.001, now + 0.45);
    catchGain.gain.linearRampToValueAtTime(0.15, now + 0.56);
    catchGain.gain.exponentialRampToValueAtTime(0.001, now + 1.06);
    catchOsc.connect(catchFilter);
    catchFilter.connect(catchGain);
    catchGain.connect(this.ctx.destination);
    catchOsc.start(now + 0.45);
    catchOsc.stop(now + 1.08);
  }

  public playEngineStop() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(44, now);
    osc.frequency.exponentialRampToValueAtTime(11, now + 0.44);
    gain.gain.setValueAtTime(0.10, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  public playGearShift() {
    this.unlock();
    this.playClick(155, 0.065);
  }

  public playGearGrind() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.linearRampToValueAtTime(68, now + 0.17);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playAirBrakeHiss() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const buf = this.createNoiseBuffer(0.22);
    if (!buf) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1250;
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  public playFineAlert() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [520, 390].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.05, now + idx * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.1);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.11);
    });
  }

  public playHorn() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [175, 220, 262];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1150;
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.5);
    }
  }

  private playClick(freq: number, duration: number) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + duration);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
