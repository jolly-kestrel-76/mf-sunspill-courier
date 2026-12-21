// All sound is synthesized with WebAudio: an engine hum that follows the throttle,
// chimes for rings and deliveries, a soft thud for hard arrivals. M toggles mute.
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch { return false; }
  }
  function tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  return {
    unlock: ensure,
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    engine(throttle, speed, flying) {
      if (!ctx || muted) return;
      const target = flying ? 0.028 + throttle * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      engineOsc.frequency.setTargetAtTime(52 + throttle * 68 + speed * 0.35, ctx.currentTime, 0.12);
    },
    ring(perfect) { tone(perfect ? 1046 : 880, 0.35, 'sine', 0.18); tone(perfect ? 1568 : 1318, 0.45, 'sine', 0.14, 0.09); },
    chute() { tone(520, 0.25, 'triangle', 0.1, 0, 340); },
    delivered() { [659, 880, 1174].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, i * 0.1)); },
    miss() { tone(220, 0.35, 'triangle', 0.12, 0, 165); },
    stall() { tone(740, 0.16, 'square', 0.05); tone(740, 0.16, 'square', 0.05, 0.2); },
    thud(hard) { tone(hard ? 70 : 95, 0.4, 'sine', hard ? 0.3 : 0.16, 0, 42); },
    complete() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.16, i * 0.13)); },
    click() { tone(660, 0.08, 'triangle', 0.1); },
  };
}
