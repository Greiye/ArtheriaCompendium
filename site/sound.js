// Every sound in the compendium is synthesised in the browser: no audio files.

// ---------- sound: synthesised paper, no audio files ----------

export const sound = (() => {
  let ctx = null;
  let on = localStorage.getItem('artheria-sound') !== 'off';
  const btn = document.getElementById('soundToggle');
  const paint = () => {
    btn.setAttribute('aria-pressed', String(on));
    document.getElementById('soundLabel').textContent = on ? 'Page sounds on' : 'Page sounds off';
    document.getElementById('soundWaves').style.opacity = on ? '1' : '.2';
  };
  btn.addEventListener('click', () => { on = !on; localStorage.setItem('artheria-sound', on ? 'on' : 'off'); paint(); if (on) page(); });
  paint();

  const audio = () => {
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  // Noise with sparse sharp grains: dry paper crackle rather than hiss.
  const noise = (c, seconds, grain = 0.03) => {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < grain ? 1 : 0.3);
    return buf;
  };

  function page() {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + 0.01; const dur = 0.62 + Math.random() * 0.12;
    const src = c.createBufferSource(); src.buffer = noise(c, dur);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(1100, t);
    bp.frequency.exponentialRampToValueAtTime(4200, t + dur * 0.3);
    bp.frequency.exponentialRampToValueAtTime(1600, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.05);   // the lift
    g.gain.exponentialRampToValueAtTime(0.07, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.32, t + dur * 0.62); // the swish as it falls
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp).connect(bp).connect(g).connect(c.destination);
    src.start(t); src.stop(t + dur);
  }

  function book() {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + 0.01;
    // the slide out from between its neighbours
    const slide = c.createBufferSource(); slide.buffer = noise(c, 0.3, 0.01);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const sg = c.createGain();
    sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.16, t + 0.08); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    slide.connect(lp).connect(sg).connect(c.destination); slide.start(t); slide.stop(t + 0.3);
    // and a soft knock of the cover
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(170, t + 0.26); o.frequency.exponentialRampToValueAtTime(70, t + 0.4);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t + 0.26); og.gain.exponentialRampToValueAtTime(0.22, t + 0.27); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(og).connect(c.destination); o.start(t + 0.26); o.stop(t + 0.45);
  }
  // The ward breaking: a low hum that swells, a bright chime, and a rush of air.
  function seal() {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + 0.01;
    [[55, 0.18], [82.5, 0.1], [110, 0.08]].forEach(([f, v]) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 2.5);
    });
    [1318.5, 1760, 2637].forEach((f, k) => {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = c.createGain(); const s = t + 0.55 + k * 0.07;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.07 / (k + 1), s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 1.8);
      o.connect(g).connect(c.destination); o.start(s); o.stop(s + 1.9);
    });
    const air = c.createBufferSource(); air.buffer = noise(c, 1.4, 0.005);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.6;
    bp.frequency.setValueAtTime(300, t + 0.5); bp.frequency.exponentialRampToValueAtTime(2400, t + 1.9);
    const ag = c.createGain();
    ag.gain.setValueAtTime(0.0001, t + 0.5); ag.gain.exponentialRampToValueAtTime(0.2, t + 0.8); ag.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    air.connect(bp).connect(ag).connect(c.destination); air.start(t + 0.5); air.stop(t + 1.95);
  }

  // Lighting a source. Flames catch with a crackle; magelight rings; night vision is a soft breath.
  function ignite(kind) {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + 0.01;
    if (kind === 'magelight') {
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1560, t + 0.35);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.95);
      return;
    }
    const night = kind === 'night';
    const dur = night ? 0.7 : { candle: 0.35, torch: 0.6, lantern: 0.5 }[kind] || 0.5;
    const src = c.createBufferSource(); src.buffer = noise(c, dur, night ? 0 : 0.08);
    const f = c.createBiquadFilter();
    f.type = night ? 'lowpass' : 'bandpass'; f.frequency.value = night ? 500 : 1800; f.Q.value = 0.5;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(night ? 0.12 : 0.3, t + (night ? 0.25 : 0.03)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(c.destination); src.start(t); src.stop(t + dur);
  }

  return { page, book, seal, ignite };
})();

