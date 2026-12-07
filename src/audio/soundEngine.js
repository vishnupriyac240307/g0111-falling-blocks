/**
 * Web Audio API synthesizer for G0111 – Falling Blocks.
 * Generates zero-asset arcade sound effects and adaptive synthwave background music.
 */

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.muted = false;
    this.sfxVolume = 0.75;
    this.musicVolume = 0.45;
    this.musicTimer = null;
    this.musicStep = 0;
    this.currentLevel = 1;
    this.musicRunning = false;
  }

  ensureContext() {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setSettings({ muted, sfxVolume, musicVolume }) {
    if (typeof muted === 'boolean') this.muted = muted;
    if (typeof sfxVolume === 'number') this.sfxVolume = sfxVolume;
    if (typeof musicVolume === 'number') this.musicVolume = musicVolume;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.32, now, 0.03);
  }

  playTone({
    freq = 440,
    endFreq = freq,
    duration = 0.08,
    type = 'triangle',
    gain = 0.2,
    delay = 0,
    target = 'sfx',
  }) {
    if (!this.ensureContext() || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(target === 'music' ? this.musicGain : this.sfxGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise({ duration = 0.25, gain = 0.35, filterFreq = 800, delay = 0 }) {
    if (!this.ensureContext() || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + duration);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    source.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);

    source.start(now);
    source.stop(now + duration + 0.02);
  }

  // Required SFX Events
  playMove() {
    this.playTone({ freq: 290, endFreq: 340, duration: 0.04, type: 'sine', gain: 0.12 });
  }

  playRotate() {
    this.playTone({ freq: 420, endFreq: 660, duration: 0.075, type: 'triangle', gain: 0.18 });
  }

  playLand(isHeavy = false) {
    if (isHeavy) {
      this.playTone({ freq: 140, endFreq: 48, duration: 0.18, type: 'sawtooth', gain: 0.3 });
      this.playNoise({ duration: 0.14, gain: 0.22, filterFreq: 420 });
    } else {
      this.playTone({ freq: 170, endFreq: 85, duration: 0.08, type: 'triangle', gain: 0.2 });
    }
  }

  playRowClear(count = 1) {
    if (count >= 2) {
      // Multi-row arpeggio
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.slice(0, Math.min(4, count + 1)).forEach((freq, i) => {
        this.playTone({
          freq,
          endFreq: freq * 1.04,
          duration: 0.18,
          type: 'triangle',
          gain: 0.24,
          delay: i * 0.055,
        });
      });
    } else {
      this.playTone({ freq: 440, endFreq: 880, duration: 0.16, type: 'triangle', gain: 0.22 });
    }
  }

  playBomb() {
    this.playNoise({ duration: 0.42, gain: 0.48, filterFreq: 1400 });
    this.playTone({ freq: 150, endFreq: 34, duration: 0.36, type: 'sawtooth', gain: 0.36 });
  }

  playLightning() {
    this.playNoise({ duration: 0.22, gain: 0.32, filterFreq: 3800 });
    this.playTone({ freq: 1320, endFreq: 220, duration: 0.24, type: 'sawtooth', gain: 0.24 });
    this.playTone({ freq: 920, endFreq: 1640, duration: 0.12, type: 'square', gain: 0.15, delay: 0.05 });
  }

  playRainbow() {
    const scale = [523.25, 659.25, 783.99, 987.77, 1174.66];
    scale.forEach((f, idx) => {
      this.playTone({ freq: f, duration: 0.14, type: 'sine', gain: 0.18, delay: idx * 0.04 });
    });
  }

  playCombo(comboCount) {
    const base = 520 + Math.min(comboCount, 6) * 90;
    this.playTone({ freq: base, endFreq: base * 1.25, duration: 0.15, type: 'sine', gain: 0.22 });
  }

  playHint() {
    this.playTone({ freq: 587.33, duration: 0.09, type: 'sine', gain: 0.18 });
    this.playTone({ freq: 880, duration: 0.14, type: 'triangle', gain: 0.2, delay: 0.07 });
  }

  playHold() {
    this.playTone({ freq: 360, endFreq: 540, duration: 0.08, type: 'sine', gain: 0.16 });
  }

  playCountdownTick(isGo = false) {
    this.playTone({
      freq: isGo ? 880 : 440,
      endFreq: isGo ? 1046.5 : 440,
      duration: isGo ? 0.2 : 0.09,
      type: 'triangle',
      gain: isGo ? 0.24 : 0.16,
    });
  }

  playSurge() {
    this.playTone({ freq: 240, endFreq: 720, duration: 0.22, type: 'sawtooth', gain: 0.16 });
  }

  playLevelComplete() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((freq, idx) => {
      this.playTone({
        freq,
        duration: idx === fanfare.length - 1 ? 0.42 : 0.15,
        type: 'triangle',
        gain: 0.25,
        delay: idx * 0.09,
      });
    });
  }

  playGameOver() {
    const descend = [392, 349.23, 293.66, 196];
    descend.forEach((freq, idx) => {
      this.playTone({
        freq,
        endFreq: freq * 0.92,
        duration: 0.24,
        type: 'sawtooth',
        gain: 0.2,
        delay: idx * 0.13,
      });
    });
  }

  // Procedural Synthwave Background Loop
  startMusic(level = 1) {
    this.currentLevel = level;
    if (!this.ensureContext()) return;
    if (this.musicRunning) return;
    this.musicRunning = true;
    this.musicStep = 0;

    const tempoMsByLevel = {
      0: 168,
      1: 245, 2: 225, 3: 205, 4: 195, 5: 185,
      6: 175, 7: 170, 8: 162, 9: 155, 10: 145,
    };
    const stepMs = tempoMsByLevel[level] ?? 190;

    const tick = () => {
      if (!this.musicRunning) return;
      this.scheduleMusicStep();
      const nextInterval = tempoMsByLevel[this.currentLevel] ?? stepMs;
      this.musicTimer = window.setTimeout(tick, nextInterval);
    };
    tick();
  }

  setMusicLevel(level) {
    this.currentLevel = level;
  }

  stopMusic() {
    this.musicRunning = false;
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  scheduleMusicStep() {
    if (!this.ctx || this.muted || this.musicVolume <= 0.01) return;
    const bassPatterns = [
      [110, 110, 146.83, 130.81, 98, 98, 130.81, 123.47],
      [110, 220, 130.81, 196, 146.83, 220, 164.81, 146.83],
      [98, 196, 116.54, 174.61, 130.81, 196, 146.83, 116.54],
      [82.41, 164.81, 110, 196, 98, 196, 123.47, 220],
    ];
    const arpScales = [
      [440, 523.25, 659.25, 783.99],
      [440, 523.25, 659.25, 880],
      [392, 466.16, 587.33, 783.99],
      [329.63, 440, 523.25, 659.25, 783.99],
    ];

    const tier = this.currentLevel === 0 ? 3 : Math.min(3, Math.floor((this.currentLevel - 1) / 3));
    const bass = bassPatterns[tier] ?? bassPatterns[0];
    const arp = arpScales[tier] ?? arpScales[0];
    const step = this.musicStep % 16;

    // Bass pulse
    const bassFreq = bass[step % bass.length];
    this.playTone({
      freq: bassFreq,
      duration: 0.14,
      type: 'triangle',
      gain: 0.22,
      target: 'music',
    });

    // Off-beat synth arp
    if (step % 2 === 1) {
      const note = arp[(step >> 1) % arp.length];
      this.playTone({
        freq: note,
        duration: 0.11,
        type: 'sine',
        gain: 0.12,
        target: 'music',
      });
    }

    this.musicStep += 1;
  }
}
