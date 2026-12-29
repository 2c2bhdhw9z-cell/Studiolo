// A gentle bell chime with Web Audio: three soft partials with a slow decay.
let ctx = null;

// Call from a click or key press so the browser lets the page make sound later.
export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    ctx = null;
  }
}

export function chimeOnce() {
  unlockAudio();
  if (!ctx) return;
  const t = ctx.currentTime + 0.02;
  for (const [freq, gain, decay] of [[659.25, 0.16, 2.4], [987.77, 0.07, 1.8], [1318.5, 0.04, 1.2]]) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }
}

// Rings every 3 s until the returned stop() is called, or for at most `maxMs`.
export function startChime(maxMs = 60000) {
  chimeOnce();
  const iv = setInterval(chimeOnce, 3000);
  const to = setTimeout(stop, maxMs);
  function stop() {
    clearInterval(iv);
    clearTimeout(to);
  }
  return stop;
}
