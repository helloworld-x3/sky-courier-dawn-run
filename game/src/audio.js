// audio.js — procedural engine hum, wind and chimes. No audio files.
// Everything is synthesised with WebAudio after the first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const sub = ctx.createOscillator();
    sub.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    sub.start();
    engineOsc.detune.value = 0;
    sub.detune.value = -1205;

    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(band).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (muted && engineGain) {
        engineGain.gain.value = 0;
        windGain.gain.value = 0;
      }
      return muted;
    },
    update(flight, flying) {
      if (!ctx || muted) return;
      const rpm = 38 + flight.throttle * 88;
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + flight.throttle * 0.05 : 0, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(
        flying ? Math.min(0.11, Math.max(0, (flight.speed - 26) / 620)) : 0,
        ctx.currentTime, 0.15,
      );
    },
    ring() { tone(880, 0.16); tone(1318, 0.24, 'sine', 0.1, 0.07); },
    touchdown() { tone(140, 0.18, 'triangle', 0.16); },
    crash() {
      tone(70, 0.7, 'sawtooth', 0.2);
      tone(48, 0.9, 'square', 0.14, 0.05);
    },
    warn() { tone(1175, 0.09, 'square', 0.045); },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, i * 0.13));
    },
  };
}
