const STORAGE_KEY_MUTED = 'fruit-flick:muted';

function loadMutedPreference() {
  try {
    return localStorage.getItem(STORAGE_KEY_MUTED) === 'true';
  } catch {
    return false;
  }
}

function saveMutedPreference(muted) {
  try {
    localStorage.setItem(STORAGE_KEY_MUTED, String(muted));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Reusable cartoon sound manager powered by Web Audio synthesis,
 * with optional AudioBuffer loading for custom files in assets/audio/.
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.muted = loadMutedPreference();
    this.volume = 0.5;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    saveMutedPreference(this.muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  async loadBuffer(key, url) {
    this.unlock();
    if (!this.ctx) return false;

    try {
      const response = await fetch(url);
      const data = await response.arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(data);
      this.buffers.set(key, buffer);
      return true;
    } catch (err) {
      console.warn(`Failed to load sound "${key}":`, err.message);
      return false;
    }
  }

  playBuffer(key, rate = 1) {
    if (this.muted || !this.ctx || !this.masterGain) return false;
    const buffer = this.buffers.get(key);
    if (!buffer) return false;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(this.masterGain);
    source.start();
    return true;
  }

  play(name, options = {}) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;

    // Allow custom audio files to override synthesized defaults seamlessly
    if (this.buffers.has(name)) {
      this.playBuffer(name, options.rate ?? 1);
      return;
    }

    switch (name) {
      case 'flick':
        this.playFlick();
        break;
      case 'pop':
      case 'catch':
        this.playPop();
        break;
      case 'combo':
        this.playCombo(options.streak ?? 2);
        break;
      case 'bounce':
        this.playBounce();
        break;
      case 'miss':
        this.playMiss();
        break;
      case 'clang':
        this.playClang();
        break;
      case 'hazard':
        this.playHazard();
        break;
      case 'button':
        this.playButton();
        break;
      case 'start':
        this.playStart();
        break;
      case 'win':
        this.playWin();
        break;
      case 'gameOver':
        this.playGameOver();
        break;
      default:
        break;
    }
  }

  tone({ type = 'sine', startFreq, endFreq, duration, gain = 0.25, delay = 0 }) {
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t0);
    if (endFreq && endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);
    env.connect(this.masterGain);

    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playFlick() {
    this.tone({ type: 'triangle', startFreq: 240, endFreq: 720, duration: 0.11, gain: 0.18 });
  }

  playPop() {
    this.tone({ type: 'sine', startFreq: 360, endFreq: 860, duration: 0.12, gain: 0.26 });
    this.tone({ type: 'triangle', startFreq: 660, endFreq: 1046, duration: 0.16, gain: 0.14, delay: 0.04 });
  }

  playCombo(streak = 2) {
    const semitones = Math.min(8, Math.max(0, (streak - 2) * 2));
    const scale = Math.pow(2, semitones / 12);
    this.tone({ type: 'triangle', startFreq: 523 * scale, duration: 0.11, gain: 0.2, delay: 0 });
    this.tone({ type: 'triangle', startFreq: 659 * scale, duration: 0.13, gain: 0.22, delay: 0.07 });
    this.tone({ type: 'sine', startFreq: 784 * scale, endFreq: 1046 * scale, duration: 0.2, gain: 0.24, delay: 0.14 });
  }

  playBounce() {
    this.tone({ type: 'sine', startFreq: 190, endFreq: 290, duration: 0.09, gain: 0.12 });
  }

  playMiss() {
    this.tone({ type: 'sawtooth', startFreq: 280, endFreq: 120, duration: 0.24, gain: 0.16 });
  }

  playClang() {
    this.tone({ type: 'square', startFreq: 420, endFreq: 260, duration: 0.09, gain: 0.11 });
    this.tone({ type: 'triangle', startFreq: 780, endFreq: 520, duration: 0.14, gain: 0.12, delay: 0.01 });
  }

  playHazard() {
    this.tone({ type: 'sawtooth', startFreq: 340, endFreq: 95, duration: 0.22, gain: 0.2 });
    this.tone({ type: 'square', startFreq: 180, endFreq: 70, duration: 0.26, gain: 0.12, delay: 0.04 });
  }

  playButton() {
    this.tone({ type: 'triangle', startFreq: 520, endFreq: 640, duration: 0.06, gain: 0.14 });
  }

  playStart() {
    this.tone({ type: 'triangle', startFreq: 392, duration: 0.12, gain: 0.18, delay: 0 });
    this.tone({ type: 'triangle', startFreq: 523, duration: 0.12, gain: 0.18, delay: 0.08 });
    this.tone({ type: 'triangle', startFreq: 659, duration: 0.22, gain: 0.2, delay: 0.16 });
  }

  playWin() {
    this.tone({ type: 'triangle', startFreq: 523, duration: 0.12, gain: 0.2, delay: 0 });
    this.tone({ type: 'triangle', startFreq: 659, duration: 0.12, gain: 0.2, delay: 0.1 });
    this.tone({ type: 'triangle', startFreq: 784, duration: 0.14, gain: 0.22, delay: 0.2 });
    this.tone({ type: 'sine', startFreq: 1046, duration: 0.36, gain: 0.24, delay: 0.32 });
  }

  playGameOver() {
    this.tone({ type: 'triangle', startFreq: 440, endFreq: 392, duration: 0.18, gain: 0.2, delay: 0 });
    this.tone({ type: 'triangle', startFreq: 349, endFreq: 293, duration: 0.22, gain: 0.2, delay: 0.16 });
    this.tone({ type: 'sine', startFreq: 261, endFreq: 196, duration: 0.34, gain: 0.22, delay: 0.34 });
  }
}
