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

  // speed: how hard the page was turned (1 a steady turn; up to about 2 a flick), which
  // makes the rustle shorter and louder
  function page(speed = 1) {
    const c = on && audio(); if (!c) return;
    const sp = Math.min(2.2, Math.max(0.6, Number(speed) || 1));
    const t = c.currentTime + 0.01; const dur = (0.62 + Math.random() * 0.12) / Math.sqrt(sp);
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
    g.gain.exponentialRampToValueAtTime(Math.min(0.5, 0.32 * Math.sqrt(sp)), t + dur * 0.62); // the swish as it falls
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

  // ----- the gate -----

  // Brown noise: deep and rough, the body of moving stone.
  const brown = (c, seconds) => {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0; let grit = 1; let target = 1;
    for (let i = 0; i < d.length; i++) {
      if (i % 900 === 0) target = 0.35 + Math.random() * 0.9; // stone catching and releasing
      grit += (target - grit) * 0.004;
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.2 * grit;
    }
    return buf;
  };
  const clink = (c, t, freq, vol, decay = 0.35) => {
    [1, 2.76, 5.4].forEach((m, k) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol / (k + 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + decay / (k * 0.6 + 1));
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + decay + 0.05);
    });
  };

  // The runes' hum: two close tones beating slowly, with a shimmer that breathes.
  // Returns a stop function. Waits for the browser to allow sound if it must.
  function hum() {
    let nodes = null; let stopped = false;
    const start = () => {
      if (stopped || nodes) return;
      const c = on && audio(); if (!c) return;
      const t = c.currentTime;
      const out = c.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.055, t + 2.5);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      lp.connect(out).connect(c.destination);
      const oscs = [[73.4, 'sine', 1], [73.9, 'sine', 0.9], [146.8, 'triangle', 0.25], [587, 'sine', 0.06], [881, 'sine', 0.035]].map(([f, type, v]) => {
        const o = c.createOscillator(); o.type = type; o.frequency.value = f;
        const g = c.createGain(); g.gain.value = v; o.connect(g).connect(lp); o.start(); return o;
      });
      const lfo = c.createOscillator(); lfo.frequency.value = 0.22;
      const depth = c.createGain(); depth.gain.value = 0.018;
      lfo.connect(depth).connect(out.gain); lfo.start();
      nodes = { c, out, oscs: [...oscs, lfo] };
    };
    const kick = () => { start(); if (nodes) { removeEventListener('pointerdown', kick, true); removeEventListener('keydown', kick, true); } };
    start();
    if (!nodes) { addEventListener('pointerdown', kick, true); addEventListener('keydown', kick, true); }
    return (fade = 1.5) => {
      stopped = true;
      removeEventListener('pointerdown', kick, true); removeEventListener('keydown', kick, true);
      if (!nodes) return;
      const { c, out, oscs } = nodes; const t = c.currentTime;
      out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), t);
      out.gain.exponentialRampToValueAtTime(0.0001, t + fade);
      oscs.forEach((o) => o.stop(t + fade + 0.1));
    };
  }

  // Key in the padlock: two ratchet clicks, then the shackle snapping free.
  function unlock() {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + 0.01;
    [0, 0.11, 0.2].forEach((dt, k) => {
      const s = c.createBufferSource(); s.buffer = noise(c, 0.04, 0.3);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200 + k * 600; bp.Q.value = 6;
      const g = c.createGain(); g.gain.setValueAtTime(0.5, t + dt); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.04);
      s.connect(bp).connect(g).connect(c.destination); s.start(t + dt); s.stop(t + dt + 0.05);
    });
    clink(c, t + 0.34, 1180, 0.16, 0.5);
    clink(c, t + 0.36, 1730, 0.08, 0.3);
  }

  // The lock and chains falling onto stone.
  function lockDrop(delay = 0.55) {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + delay;
    clink(c, t, 410, 0.3, 0.8);
    const thud = c.createOscillator(); thud.type = 'sine';
    thud.frequency.setValueAtTime(120, t); thud.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    const tg = c.createGain(); tg.gain.setValueAtTime(0.0001, t); tg.gain.exponentialRampToValueAtTime(0.35, t + 0.008); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    thud.connect(tg).connect(c.destination); thud.start(t); thud.stop(t + 0.35);
    for (let k = 0; k < 9; k++) clink(c, t - 0.25 + k * 0.045 + Math.random() * 0.02, 2200 + Math.random() * 1600, 0.05, 0.12);
    clink(c, t + 0.22, 520, 0.12, 0.4);
  }

  // Two stone doors grinding apart, loud, then settling with a thud.
  function grind(duration = 2.6, delay = 0) {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = brown(c, duration + 0.3);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
    const rumble = c.createBiquadFilter(); rumble.type = 'peaking'; rumble.frequency.value = 90; rumble.gain.value = 9;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.85, t + 0.35);
    g.gain.setValueAtTime(0.85, t + duration - 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(lp).connect(rumble).connect(g).connect(c.destination); src.start(t); src.stop(t + duration + 0.2);
    // grit scraping between the slabs
    const grit = c.createBufferSource(); grit.buffer = noise(c, duration, 0.06);
    const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1500; hp.Q.value = 0.8;
    const gg = c.createGain(); gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(0.08, t + 0.4); gg.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    grit.connect(hp).connect(gg).connect(c.destination); grit.start(t); grit.stop(t + duration);
    // the doors coming to rest
    const end = t + duration - 0.05;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(70, end); o.frequency.exponentialRampToValueAtTime(32, end + 0.5);
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, end); og.gain.exponentialRampToValueAtTime(0.5, end + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, end + 0.6);
    o.connect(og).connect(c.destination); o.start(end); o.stop(end + 0.65);
  }

  // Air rushing past as the view moves into the hall.
  function whoosh(duration = 1.8) {
    const c = on && audio(); if (!c) return;
    const t = c.currentTime + 0.01;
    const s = c.createBufferSource(); s.buffer = noise(c, duration, 0);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(250, t); bp.frequency.exponentialRampToValueAtTime(1800, t + duration);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + duration * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    s.connect(bp).connect(g).connect(c.destination); s.start(t); s.stop(t + duration);
  }

  return { page, book, seal, ignite, hum, unlock, lockDrop, grind, whoosh };
})();

