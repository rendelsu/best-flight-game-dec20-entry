// Sound, all synthesised: a radial engine that follows the throttle, wind that
// rises with speed, a post-bell chime for rings, and a thump for coral arrivals.
// No audio files, no network — WebAudio oscillators and filtered noise only.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, master = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    const noiseLen = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master);
    noise.start();
    return true;
  }

  function update(throttle, speed, flying) {
    if (!ctx) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(48 + throttle * 95 + speed * 0.25, t, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.075 : 0, t, 0.12);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.11, speed * 0.0016) : 0, t, 0.2);
  }

  function tone(freq, dur, type, vol, when) {
    if (!ensure()) return;
    const t = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock: ensure,
    update,
    ringChime(centred) { tone(centred ? 1320 : 990, 0.35, 'sine', 0.16); tone(centred ? 1980 : 1485, 0.5, 'sine', 0.09, 0.07); },
    stallHorn() { tone(220, 0.16, 'square', 0.05); },
    touchdown(grade) {
      if (grade === 'greaser') { tone(660, 0.3, 'triangle', 0.14); tone(880, 0.45, 'triangle', 0.12, 0.12); }
      else if (grade === 'crash') { tone(70, 0.7, 'sawtooth', 0.22); tone(48, 0.9, 'square', 0.16, 0.05); }
      else tone(140, 0.25, 'triangle', 0.16);
    },
    click() { tone(740, 0.07, 'triangle', 0.07); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.13, i * 0.13)); },
  };
}
