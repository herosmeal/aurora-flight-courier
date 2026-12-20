// Synthesized sound: engine hum, wind, chimes and thuds, all WebAudio.
// Nothing is loaded; the first key press or click wakes the context.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0, seed = 123456789; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x40000000 - 1; };
    for (let i = 0; i < len; i++) { last = last * 0.96 + rnd() * 0.14; data[i] = last; }
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp).connect(windGain).connect(ctx.destination);
    src.start();
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    wake: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(throttle, speedKt, flying) {
      if (!ctx) return;
      const on = flying && !muted;
      engine.frequency.value = 52 + throttle * 88;
      engineGain.gain.value += ((on ? 0.028 + throttle * 0.05 : 0) - engineGain.gain.value) * 0.12;
      windGain.gain.value += ((on ? Math.min(0.11, speedKt / 1600) : 0) - windGain.gain.value) * 0.08;
    },
    event(type) {
      if (!ctx || muted) return;
      if (type === 'ring' || type === 'pad') { tone(880, 0.22); tone(1318, 0.34, 'sine', 0.14, null, 0.09); }
      else if (type === 'drop') tone(520, 0.4, 'sine', 0.1, 190);
      else if (type === 'touchdown') { tone(96, 0.28, 'triangle', 0.3, 58); tone(660, 0.3, 'sine', 0.1, null, 0.12); }
      else if (type === 'bump' || type === 'splash') tone(140, 0.3, 'triangle', 0.24, 70);
      else if (type === 'crash') { tone(90, 0.9, 'sawtooth', 0.26, 34); tone(220, 0.7, 'triangle', 0.18, 55, 0.05); }
      else if (type === 'success') [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.16, null, i * 0.13));
      else if (type === 'click') tone(740, 0.07, 'triangle', 0.08);
    },
  };
}
