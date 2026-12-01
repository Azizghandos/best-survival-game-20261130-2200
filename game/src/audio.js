// Tiny synthesised sounds for Emberfall Vale. No audio files: every sound is
// an oscillator or filtered noise burst made in WebAudio when the game needs it.
// Audio starts only after the player's first gesture (browser policy).
export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    master: null,
  };

  audio.unlock = function unlock() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.22;
      audio.master.connect(audio.ctx.destination);
    } catch {
      audio.ctx = null;
    }
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, filterFreq, vol) {
    if (!audio.ctx || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
    const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 900;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.4, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(t0);
  }

  audio.chop = () => noise(0.09, 700, 0.55);
  audio.pickup = () => { tone(660, 0.09, 'sine', 0.4); tone(990, 0.12, 'sine', 0.35); };
  audio.eat = () => { tone(420, 0.08, 'triangle', 0.4); setTimeout(() => tone(520, 0.08, 'triangle', 0.35), 70); };
  audio.build = () => { noise(0.14, 500, 0.6); tone(140, 0.14, 'triangle', 0.5, 90); };
  audio.swing = () => noise(0.12, 2400, 0.25);
  audio.hit = () => { noise(0.1, 1200, 0.5); tone(220, 0.1, 'square', 0.3, 140); };
  audio.bite = () => { tone(180, 0.22, 'sawtooth', 0.5, 70); noise(0.12, 500, 0.4); };
  audio.wolfDown = () => { tone(320, 0.25, 'triangle', 0.4, 130); tone(480, 0.3, 'sine', 0.3); };
  audio.cook = () => { noise(0.25, 1000, 0.3); tone(540, 0.15, 'sine', 0.3, 760); };
  audio.growl = () => { tone(95, 0.7, 'sawtooth', 0.32, 60); };
  audio.dawn = () => { tone(392, 0.3, 'sine', 0.3); setTimeout(() => tone(523, 0.35, 'sine', 0.3), 160); setTimeout(() => tone(659, 0.4, 'sine', 0.28), 320); };
  audio.night = () => { tone(220, 0.5, 'triangle', 0.3, 110); };
  audio.toggleMute = function toggleMute() {
    audio.muted = !audio.muted;
    return audio.muted;
  };
  return audio;
}
