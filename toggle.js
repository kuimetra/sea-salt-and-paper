/* The theme button's drawing: paper triangles that fold from a sun into a moon, two of its rays into a star. */
(function (root) {
  'use strict';
  const at = (r, deg, cx = 32, cy = 32) =>
    [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)];
  const SUN = ['#f26a0f', '#c2410c', '#fb8500', '#a93608'];
  const MOON = ['#f4f8ff', '#b9c9ea', '#dbe5fb', '#93a8d6'];
  const tris = [];   // [sun points, moon points, sun colour, moon colour]

  // The sun's disc folds into the crescent.
  const n = 8, outer = [], moonOuter = [], moonInner = [];
  for (let i = 0; i <= n; i++) {
    outer.push(at(18, 5 + 360 * i / n));
    const o = at(24, 5 + 260 * i / n, 30, 34), k = .72 * Math.sin(Math.PI * i / n);
    moonOuter.push(o);
    moonInner.push([o[0] + (30 - o[0]) * k, o[1] + (34 - o[1]) * k]);
  }
  const centre = [32, 32];
  for (let i = 0; i < n; i++) {
    tris.push([[outer[i], outer[i + 1], centre], [moonOuter[i], moonOuter[i + 1], moonInner[i]], SUN[2 * i % 4], MOON[2 * i % 4]]);
    tris.push([[centre, outer[i + 1], centre], [moonInner[i], moonOuter[i + 1], moonInner[i + 1]], SUN[(2 * i + 1) % 4], MOON[(2 * i + 1) % 4]]);
  }

  // Two rays pair up into a star; the others tuck away into the thick of the crescent.
  const [x, y, s] = [54, 13, 7], hidden = Array(3).fill([17, 47]);
  const star = [
    [[x, y - s], [x + s * .87, y + s / 2], [x - s * .87, y + s / 2]],
    [[x, y + s], [x - s * .87, y - s / 2], [x + s * .87, y - s / 2]],
  ];
  for (let i = 0; i < 8; i++) {
    const d = i * 45 - 90;
    tris.push([[at(33, d), at(21.5, d - 15), at(21.5, d + 15)], star[i] || hidden,
      SUN[i % 2 ? 1 : 0], star[i] ? '#ffe9a3' : MOON[2]]);
  }

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => a + (b - a) * t;

  // Draws into `button` and returns set(dark, instant).
  root.SSPToggle = function (button) {
    button.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true">${'<polygon stroke-width=".3"/>'.repeat(tris.length)}</svg>`;
    const nodes = button.querySelectorAll('polygon');
    let t = 0, frame = 0;
    const draw = () => tris.forEach(([sun, moon, from, to], i) => {
      nodes[i].setAttribute('points', sun.map((p, j) => `${mix(p[0], moon[j][0], t)},${mix(p[1], moon[j][1], t)}`).join(' '));
      const a = rgb(from), b = rgb(to), colour = `rgb(${a.map((v, j) => Math.round(mix(v, b[j], t)))})`;
      nodes[i].setAttribute('fill', colour);
      nodes[i].setAttribute('stroke', colour);
    });
    return function set(dark, instant) {
      cancelAnimationFrame(frame);
      const from = t, to = dark ? 1 : 0, start = performance.now();
      if (instant) { t = to; return draw(); }
      const step = now => {
        const x = Math.max(0, Math.min(1, (now - start) / 750));
        t = mix(from, to, x < .5 ? 4 * x * x * x : 1 - Math.pow(2 - 2 * x, 3) / 2);
        draw();
        if (x < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
  };
})(this);
