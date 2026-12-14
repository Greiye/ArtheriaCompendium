// A turning leaf that bends like paper, in every browser.
//
// The leaf is cut into thin vertical strips, each hinged to the one before it, so the
// page can curl: its free edge leads and the part by the spine follows. Every strip
// holds a clipped copy of the page's front and of its back, so the text stays real,
// selectable HTML throughout. Each strip is shaded by how far it has turned from the
// light, and the leaf casts a shadow on the page beneath it that follows the curl.
//
// p is how far the leaf has turned: 0 lies flat on the right of its spine, 1 lies flat
// on the left. A backward turn is a forward turn played from 1 back to 0.

const BEND = 0.42; // how far the free edge leads the spine at mid-turn

export function makeLeaf(host, { x, w, h, front, back, strips = 14 }) {
  const n = Math.max(4, strips);
  const sw = w / n;
  const leaf = document.createElement('div');
  leaf.className = 'leaf';
  leaf.style.cssText = `left:${x}px;width:${w}px;height:${h}px`;

  // the shadow the leaf throws on the page beneath it, right of the spine
  const shadow = document.createElement('div');
  shadow.className = 'leaf-shadow';
  shadow.style.cssText = `left:${x}px;height:${h}px`;
  // and the shade it casts onto the left page as it comes down
  const shadowL = document.createElement('div');
  shadowL.className = 'leaf-shadow left';
  shadowL.style.cssText = `left:${x - w}px;width:${w}px;height:${h}px`;

  let parent = leaf; const els = [];
  for (let k = 0; k < n; k++) {
    const s = document.createElement('div');
    s.className = 'strip';
    // overlap each strip by a pixel so no seam of light shows between them
    s.style.cssText = `left:${k === 0 ? 0 : sw}px;width:${sw}px;height:${h}px`;
    s.innerHTML = `
      <div class="slice front" style="width:${sw + 1}px"><div class="slice-in" style="left:${-k * sw}px;width:${w}px">${front}</div><i class="shade"></i></div>
      <div class="slice back" style="width:${sw + 1}px"><div class="slice-in" style="left:${-(w - (k + 1) * sw)}px;width:${w}px">${back}</div><i class="shade"></i></div>`;
    parent.append(s); els.push(s); parent = s;
  }
  host.append(shadow, shadowL, leaf);

  const shades = els.map((s) => [s.querySelector('.front .shade'), s.querySelector('.back .shade')]);
  const DEG = Math.PI / 180;
  function set(p) {
    p = Math.min(1, Math.max(0, p));
    const lift = Math.sin(Math.PI * p);
    let prev = 0; let reach = 0; const front = []; const backs = [];
    for (let k = 0; k < n; k++) {
      // the angle this strip has turned from flat, the free edge leading
      const phi = -180 * Math.min(1, p + BEND * lift * (k / (n - 1)));
      els[k].style.transform = `rotateY(${(phi - prev).toFixed(3)}deg)`;
      prev = phi;
      reach += sw * Math.cos(phi * DEG);
      // turning away from the light darkens a face; the back is lit as it comes over
      const away = Math.sin(-phi * DEG);
      front.push(0.5 * away); backs.push(0.42 * away);
    }
    // each strip's shade fades into the next one's, so the bend reads as one smooth curve
    const tint = (a, b) => `linear-gradient(90deg, rgba(46,26,10,${a.toFixed(3)}), rgba(46,26,10,${b.toFixed(3)}))`;
    for (let k = 0; k < n; k++) {
      const nf = front[Math.min(n - 1, k + 1)]; const nb = backs[Math.min(n - 1, k + 1)];
      shades[k][0].style.background = tint(front[k], nf);
      shades[k][1].style.background = tint(nb, backs[k]); // the back is mirrored
    }
    // the shadow on the right page reaches as far as the leaf still overhangs it
    const over = Math.max(0, reach);
    shadow.style.width = `${Math.min(w, over + 36)}px`;
    shadow.style.opacity = (0.75 * lift).toFixed(3);
    // and darkens the left page as the leaf lands on it
    shadowL.style.opacity = (0.6 * lift * p).toFixed(3);
  }
  return {
    set,
    destroy() { leaf.remove(); shadow.remove(); shadowL.remove(); },
  };
}

// Run p from a to b, easing in and out; resolves when the turn has landed.
export function animate(ctl, a, b, ms) {
  return new Promise((done) => {
    const t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      ctl.set(a + (b - a) * ease(t));
      if (t < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
}
