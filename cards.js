/* Card faces in a folded-paper (origami) style, laid out like the printed cards. */
(function (root) {
  'use strict';

  /* Drawings on a 100x100 grid. Each part is [outline, ...folds]: the outline is
     a polygon in white, each fold is [shade, polygon] on top of it. */
  const hex = (x, y, r) => [`${x - r} ${y} ${x - r / 2} ${y - r} ${x + r / 2} ${y - r} ${x + r} ${y} ${x + r / 2} ${y + r} ${x - r / 2} ${y + r}`,
    [2, `${x} ${y} ${x + r} ${y} ${x + r / 2} ${y + r} ${x - r / 2} ${y + r}`]];
  const mirror = part => {
    const flip = s => s.split(' ').map((n, i) => i % 2 ? n : 100 - n).join(' ');
    return [flip(part[0]), ...part.slice(1).map(([shade, s]) => [shade ? 3 - shade : 1, flip(s)])];
  };
  const both = (...parts) => parts.flatMap(p => [p, mirror(p)]);

  const fish = [
    ['26 40 4 24 14 50 4 76 26 60', [2, '14 50 4 76 26 60']],
    ['22 50 48 26 76 30 96 50 76 70 48 74', [1, '22 50 48 26 60 50'], [2, '48 26 76 30 60 50'], [1, '76 30 96 50 60 50'], [2, '60 50 96 50 76 70'], [1, '22 50 60 50 48 74']],
    ['75 44 78 41 81 44 78 47', [2, '75 44 78 41 81 44 78 47']],
  ];
  const penguin = [
    ['16 30 38 22 50 8 70 18 78 52 86 86 72 94 34 94 36 58 40 34', [1, '50 8 70 18 52 36 38 22'], [2, '70 18 78 52 86 86 66 60 52 36'],
      [1, '36 58 52 36 56 94 34 94'], [2, '16 30 38 22 40 34'], [2, '72 94 86 86 66 60']],
  ];
  const crab = [
    ...both(
      ['30 46 14 30 10 8 20 18 24 6 34 22 40 42', [2, '30 46 14 30 26 26 40 42']],
      ['22 60 4 74 8 88 16 74 28 68', [1, '4 74 8 88 16 74']],
      ['28 72 16 92 26 98 30 84 40 76', [2, '16 92 26 98 30 84']]),
    ['34 40 66 40 82 56 70 76 30 76 18 56', [1, '34 40 50 40 50 76 30 76 18 56'], [2, '30 76 50 58 70 76'], [1, '50 58 82 56 70 76']],
  ];
  // Three copies for the multiplier cards: one big, two small, not touching.
  const trio = art => [[0, 22, 0.62], [64, 2, 0.36], [64, 62, 0.36]].map(([x, y, s]) => ({ x, y, s, art }));

  const ART = {
    swimmer: [
      ['44 56 40 24 56 6 70 12 56 22 54 34 62 54', [2, '44 56 40 24 54 34 62 54']],
      ['6 72 30 56 66 50 80 66 60 76 26 76', [1, '6 72 30 56 44 76 26 76'], [2, '30 56 66 50 44 76']],
      ['68 48 75 34 89 34 96 48 89 62 75 62', [2, '82 48 96 48 89 62 75 62']],
      ['4 84 22 76 40 84 58 76 76 84 96 78 96 90 76 96 58 88 40 96 22 88 4 94', [2, '22 76 40 84 40 96 22 88'], [2, '58 76 76 84 76 96 58 88']],
    ],
    shark: [
      ['44 34 66 8 68 38', [2, '56 34 66 8 68 38']],
      ['54 68 48 90 70 66', [2, '54 68 48 90 62 68']],
      ['4 40 34 30 62 32 80 46 98 22 92 52 98 82 78 60 58 70 32 74 8 68 36 54', [1, '4 40 34 30 36 54'], [2, '34 30 62 32 36 54'], [1, '36 54 80 46 78 60 58 70'], [2, '8 68 36 54 58 70 32 74'], [2, '80 46 98 22 92 52']],
      ['29 40 32 37 35 40 32 43', [2, '29 40 32 37 35 40 32 43']],
    ],
    jellyfish: [
      ...both(['26 50 16 68 26 76 18 96 36 74 28 66 36 52', [1, '16 68 26 76 36 74 28 66']],
        ['40 52 36 72 46 82 40 98 54 80 46 70 50 52', [2, '36 72 46 82 54 80 46 70']]),
      ['8 50 16 24 36 8 64 8 84 24 92 50 70 56 50 50 30 56', [1, '8 50 16 24 50 50 30 56'], [2, '36 8 50 50 16 24'],
        [1, '36 8 64 8 50 50'], [2, '64 8 84 24 50 50'], [1, '84 24 92 50 70 56 50 50']],
    ],
    crab,
    lobster: [
      ...both(
        ['44 36 28 44 16 34 24 30 34 36', [2, '16 34 28 44 30 39']],
        ['24 34 8 26 6 8 15 2 16 16 24 4 34 14 34 28', [2, '24 34 8 26 16 16 34 28']],
        ['40 48 18 54 14 66 22 60 42 54', [1, '18 54 14 66 22 60']],
        ['42 58 24 72 24 86 30 76 44 64', [2, '24 72 24 86 30 76']]),
      ['47 30 44 14 34 4 46 10 50 24 54 10 66 4 56 14 53 30'],
      ['42 30 50 24 58 30 62 56 38 56', [1, '42 30 50 24 50 56 38 56']],
      ['40 58 60 58 57 68 43 68', [2, '50 58 60 58 57 68 50 68']], ['43 70 57 70 55 79 45 79', [2, '50 70 57 70 55 79 50 79']],
      ['50 80 68 98 56 94 50 99 44 94 32 98', [1, '50 80 44 94 32 98'], [2, '50 80 68 98 56 94']],
    ],
    boat: [
      ['50 8 80 62 20 62', [1, '50 8 50 62 20 62'], [2, '50 36 62 62 50 62']],
      ['4 52 30 62 70 62 96 52 76 90 24 90', [1, '4 52 30 62 24 90'], [2, '96 52 70 62 76 90'], [1, '30 62 70 62 50 76'], [2, '24 90 50 76 76 90']],
    ],
    fish,
    starfish: [
      ['50 2 62 36 97 38 69 60 79 94 50 74 21 94 31 60 3 38 38 36', [2, '50 2 62 36 50 52'], [1, '97 38 69 60 50 52'],
        [2, '69 60 79 94 50 52'], [1, '50 74 21 94 50 52'], [2, '31 60 3 38 50 52'], [1, '38 36 50 2 50 52']],
    ],
    shell: [
      ['34 74 18 92 82 92 66 74', [2, '50 74 66 74 82 92 50 92']],
      ['50 84 8 46 12 26 30 12 50 6 70 12 88 26 92 46', [1, '50 84 8 46 12 26'], [2, '50 84 30 12 34 40'], [1, '50 84 30 12 50 6'],
        [2, '50 84 50 6 60 30'], [1, '50 84 70 12 88 26'], [2, '50 84 88 26 92 46'], [2, '50 84 12 26 24 36']],
    ],
    octopus: [
      ...both(
        ['36 52 14 58 2 52 6 64 16 68 40 62', [2, '2 52 6 64 16 68 14 58']],
        ['40 58 22 70 12 84 4 82 10 94 22 86 46 64', [1, '22 70 12 84 22 86 34 74']],
        ['44 62 34 80 36 90 26 96 42 96 44 82 52 64', [2, '34 80 36 90 42 96 44 82']]),
      ['34 8 66 8 80 32 66 56 50 66 34 56 20 32', [1, '34 8 50 30 20 32'], [2, '66 8 80 32 50 30'], [1, '20 32 50 30 50 66 34 56'], [2, '50 30 80 32 66 56 50 66']],
    ],
    penguin,
    sailor: [
      ['45 22 55 22 55 72 45 72', [2, '50 22 55 22 55 72 50 72']],
      hex(50, 14, 12),
      ['26 27 74 27 74 35 26 35', [2, '50 27 74 27 74 35 50 35']],
      ['50 96 12 74 8 48 24 62 32 60 30 70 50 78 70 70 68 60 76 62 92 48 88 74', [1, '8 48 24 62 12 74'], [2, '92 48 76 62 88 74'],
        [1, '12 74 50 78 50 96'], [2, '50 78 88 74 50 96']],
    ],
    seahorse: [
      ['46 12 44 0 52 8 58 0 62 10', [2, '52 8 58 0 62 10']],
      ['42 44 20 48 24 60 40 66', [2, '20 48 40 56 24 60']],
      ['40 22 54 8 68 14 88 26 84 34 64 28 68 46 62 60 48 72 50 82 60 80 62 90 50 96 36 88 36 72 50 56 40 42', [1, '40 22 54 8 64 28'], [2, '68 14 88 26 84 34 64 28'], [2, '40 42 64 28 68 46 50 56'], [1, '50 56 68 46 62 60 48 72'], [2, '36 72 48 72 50 82 36 88'], [1, '36 88 50 82 50 96']],
      ['55 20 58 17 61 20 58 23', [2, '55 20 58 17 61 20 58 23']],
    ],
    lighthouse: [
      ['44 28 2 42 6 62', [1, '44 28 4 52 6 62']],
      ['56 22 98 2 98 18', [1, '56 22 98 10 98 18']],
      ['36 20 50 4 64 20', [2, '50 4 64 20 50 20']],
      ['41 22 59 22 59 34 41 34'],
      ['35 36 65 36 65 42 35 42', [2, '50 36 65 36 65 42 50 42']],
      ['40 44 60 44 72 94 28 94', [1, '50 44 60 44 72 94 50 94'], [2, '38 54 62 54 66 70 36.5 62'], [2, '34 72 69 82 70.5 88 32 80']],
    ],
    shoal: trio(fish),
    colony: trio(penguin),
    captain: [
      ...both(['40 56 20 66 12 96 30 96 34 76', [2, '20 66 12 96 30 96']]),
      ['34 56 66 56 74 96 26 96', [1, '34 56 50 72 26 96'], [2, '66 56 50 72 74 96'], [2, '46 68 54 68 50 76']],
      ['34 30 66 30 62 48 50 58 38 48', [1, '50 30 66 30 62 48 50 58']],
      ['28 14 50 4 72 14 68 24 32 24', [1, '50 4 72 14 68 24 50 24']],
      ['30 24 70 24 66 32 34 32', [2, '30 24 70 24 66 32 34 32']],
    ],
    cast: trio(crab),
    mermaid: [
      ['30 8 46 2 58 14 56 36 66 58 46 46 36 40 24 52 16 34', [1, '30 8 46 2 36 24 16 34'], [2, '46 2 58 14 56 36 66 58 46 30']],
      ['34 14 48 14 48 24 41 32 34 24'],
      ['30 34 52 34 62 48 56 50 48 42 46 56 34 56 32 42 24 56 18 52', [2, '40 34 52 34 62 48 56 50 48 42']],
      ['34 58 48 56 66 68 70 82 54 92 40 86 46 74', [1, '34 58 48 56 46 74 40 86'], [2, '48 56 66 68 70 82 56 74']],
      ['68 82 80 64 96 60 86 76 98 86 74 90', [2, '68 82 96 60 86 76'], [1, '68 82 98 86 74 90']],
    ],
  };

  /* Card colours as on the rules sheet. */
  const COLOURS = {
    darkblue: '#265d9b', lightblue: '#3fb0c6', black: '#1a1a1a', yellow: '#e3b200', lightgreen: '#86bd7c', white: '#527d8a',
    purple: '#a08cc2', lightgrey: '#85898b', lightorange: '#e9a66a', lightpink: '#e4859f', orange: '#e2702c',
  };
  const PAPER = ['#fff', '#e3eaf1', '#c6d3e0'];

  /* Colour signs as printed on the rules sheet, on a 24x24 grid. */
  const FRAME = '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2.4"/>';
  const stripe = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>`;
  const SIGNS = {
    darkblue: '<path fill-rule="evenodd" d="M7 2h10a5 5 0 015 5v10a5 5 0 01-5 5H7a5 5 0 01-5-5V7a5 5 0 015-5zM16 8l-8 8h8z"/>',
    lightblue: FRAME + '<path d="M16 8v8H8z"/>',
    black: '<rect x="2" y="2" width="20" height="20" rx="5"/>',
    yellow: stripe('M5 19L19 5'),
    lightgreen: FRAME + stripe('M8 14l6-6') + '<path d="M17 12v5h-5z"/>',
    white: FRAME,
    purple: '<path d="M3 5h12L3 17zM21 7v12H9z"/>',
    lightgrey: FRAME + '<rect x="8" y="8" width="8" height="8" rx="2.5"/>',
    lightorange: FRAME + '<path d="M7 7h8l-8 8z"/>' + stripe('M11 16l5-5'),
    lightpink: FRAME + '<path d="M8 8h8l-8 8z"/>',
    orange: '<path d="M3 4h13L3 17z"/>' + stripe('M8 19L19 8'),
  };

  /* Action icons on a 24x24 grid, drawn in the card colour on a white button. */
  const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const solid = d => `<path d="${d}" fill="currentColor"/>`;
  // Four fingers, palm and thumb. `halo` widens it, to leave a white gap over the card.
  const hand = (colour, halo) =>
    `<g fill="${colour}" stroke="${colour}" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="M3.2 11V17M6.5 8.5V16M9.8 7.8V16M13.1 9.2V17" fill="none" stroke-width="${2.3 + halo}"/>` +
    `<path d="M13.5 18.5L18 13.8" fill="none" stroke-width="${2.8 + halo}"/>` +
    `<path d="M2.1 14.5H14.2V19Q12 23 8 23Q3 23 2.1 18z" stroke-width="${halo}"/></g>`;
  const PILE = line('M4 16h16M4 19h16M4 22h16');
  const ACTIONS = {
    steal: '<rect x="11" y="1" width="11" height="15" rx="1.8" fill="currentColor"/>' + hand('#fff', 1.9) + hand('currentColor', 0),
    block: solid('M14 1L5 14h5.500L9 23l10-14h-6z'),
    search: solid('M2 2h9v12H2zM13 2h9v12h-9z') + PILE.replace('M4 16h16M4 19h16M4 22h16', 'M2 17h9M2 20h9M13 17h9M13 20h9'),
    look: `<text x="2" y="12" font-size="13" font-weight="800" fill="currentColor">5</text>` + solid('M16 1l6 7h-3.500v5h-5V8H10z') + PILE,
    again: line('M5 9a8 8 0 0113-2M19 15a8 8 0 01-13 2') + solid('M21 3v8h-8zM3 21v-8h8z'),
    draw: solid('M12 1l7 8h-4v5H9V9H5z') + PILE,
    duo: solid('M3 4l8 1.500v15L3 19zM13 5.500L21 4v15l-8 1.500z'),
  };

  /* What each duo does. pair lists this card first, then its partner (dashed). Swimmer and
     crab show only their original partner; the jellyfish and lobster cards show the extra pairs. */
  const DUO = {
    swimmer: { pair: ['swimmer', 'shark*'], acts: [['steal', 1]] },
    shark: { pair: ['swimmer*', 'shark'], acts: [['steal', 1]] },
    jellyfish: { pair: ['swimmer*', 'jellyfish'], acts: [['block', 1]] },
    crab: { pair: ['crab', 'crab*'], acts: [['search', 1]] },
    lobster: { pair: ['lobster', 'crab*'], acts: [['look', 1]] },
    boat: { pair: ['boat', 'boat*'], acts: [['again', 1]] },
    fish: { pair: ['fish', 'fish*'], acts: [['draw', 1]] },
    starfish: { pair: ['starfish'], acts: [['duo', '+2']] },
  };
  const TRACK = { shell: [0, 2, 4, 6, 8, 10], octopus: [0, 3, 6, 9, 12], penguin: [1, 3, 5], sailor: [0, 5], seahorse: ['?'] };
  const PER = { lighthouse: [1, 'boat'], shoal: [1, 'fish'], colony: [2, 'penguin'], captain: [3, 'sailor'], cast: [1, 'crab'], mermaid: [1] };

  /* style: 'paper' (folded), 'flat' (one colour silhouette) or 'dashed' (partner outline). */
  function draw(name, x, y, size, style = 'paper', ink = '#fff') {
    const k = size / 100;
    const one = (part, scale) => {
      if (part.art) return `<g transform="translate(${part.x} ${part.y}) scale(${part.s})">${part.art.map(p => one(p, part.s)).join('')}</g>`;
      const [outline, ...folds] = part;
      const px = n => n / k / scale;      // a length in card units
      if (style === 'dashed') return `<polygon points="${outline}" fill="none" stroke="${ink}" stroke-width="${px(1.3)}" stroke-dasharray="${px(3.2)} ${px(2.4)}" stroke-linejoin="round"/>`;
      if (style === 'flat') return `<polygon points="${outline}" fill="${ink}" stroke="${ink}" stroke-width="${px(.4)}" stroke-linejoin="round"/>`;
      return [[0, outline], ...folds].map(([shade, points]) =>
        `<polygon points="${points}" fill="${PAPER[shade]}" stroke="#93a8bf" stroke-width="${px(.45)}" stroke-linejoin="round"/>`).join('');
    };
    return `<g transform="translate(${x} ${y}) scale(${k})">${ART[name].slice(0, style === 'dashed' && name === 'swimmer' ? -1 : undefined).map(p => one(p, 1)).join('')}</g>`;
  }

  const sign = (colour, cls = 'sign') =>
    `<svg class="${cls}" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="${colour.replace(/^(light|dark)/, '$1 ')}">${SIGNS[colour]}</svg>`;
  const placed = (content, x, y, size, ink) =>
    `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="${ink}" color="${ink}">${content}</g>`;

  const text = (x, y, s, size, ink) =>
    `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="800" fill="${ink}">${s}</text>`;
  const white = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff"/>`;
  const framed = (x, y, w, h, bg) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${bg}" stroke="#fff" stroke-width="3.5"/>`;

  // Three overlapping colour circles with a white plus, for the mermaid's colour bonus.
  const wheel = (cx, cy, ink) =>
    [['#00aeef', 0, -6], ['#ec008c', 5.2, 3], ['#ffdd00', -5.2, 3]].map(([c, x, y]) =>
      `<circle cx="${cx + x}" cy="${cy + y}" r="12" fill="${c}" style="mix-blend-mode:multiply"/>`).join('') +
    `<circle cx="${cx}" cy="${cy}" r="8" fill="#fff"/><path d="M${cx - 4.5} ${cy}h9M${cx} ${cy - 4.5}v9" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
  const TROPHY = 'M7 3h10v1.500h4V7c0 3-2 4.500-4.300 4.800C15.900 13.500 14.600 14.600 13 15v3h3.500v3h-9v-3H11v-3c-1.600-.400-2.900-1.500-3.700-3.200C5 11.500 3 10 3 7V4.500h4zM5 6.500V7c0 1.400.800 2.300 2 2.700V6.500zM17 6.500v3.200c1.200-.400 2-1.300 2-2.700v-.500z';

  /* The top-left block, placed as on the printed cards: the same square on every card,
     as wide as the two buttons under it. */
  const SIDE = 76;
  function info(type, colour, held) {
    const bg = COLOURS[colour];
    const signAt = () => placed(SIGNS[colour], 102, 19, 24, '#fff');
    const square = fill => `<rect x="17" y="17" width="${SIDE}" height="${SIDE}" rx="13" fill="${fill}" stroke="#fff" stroke-width="3.5"/>`;
    const under = 17 + SIDE + 11;
    if (DUO[type]) {
      const { pair, acts } = DUO[type];
      const pictures = pair.length === 1 ? draw(pair[0], 30, 30, 50)
        : pair.map((p, i) => draw(p.replace('*', ''), 24 + i * 29, 24 + i * 29, 33, p.endsWith('*') ? 'dashed' : 'paper')).join('');
      return square(bg) + `<path d="M47 ${18.5 + SIDE}l8 8 8-8z" fill="#fff"/>` + pictures +
        acts.map(([act, points], i) => {
          const y = under + i * 40;
          return white(17, y, 36, 36, 9) + placed(ACTIONS[act], 22, y + 5, 26, bg) +
            white(57, y, 36, 36, 9) + text(75, y + 27, points, String(points).length > 1 ? 21 : 27, bg);
        }).join('') + signAt();
    }
    if (TRACK[type]) {
      const t = TRACK[type];
      // Flush with the square's outer edge, and starting behind it so no notch shows where they join.
      return white(15.25, 71, 35.5, t.length * 20 + 30, 9) + square(bg) + draw(type, 27, 27, 56) +
        t.map((n, i) => {
          const now = i + 1 === held;
          return (now ? `<circle cx="33" cy="${107 + i * 20}" r="10.5" fill="${bg}"/>` : '') + text(33, 113 + i * 20, n, 17, now ? '#fff' : bg);
        }).join('') + signAt();
    }
    const [points, what] = PER[type];
    const ink = what ? bg : '#274b56';      // the mermaid's slate card needs a darker ink
    const counted = what ? draw(what, 56, 56, 30, 'flat', ink) : wheel(67, 68, ink);
    return square('#fff') + text(37, 49, points, 28, ink) + `<path d="M28 77L77 28" stroke="${ink}" stroke-width="3.5"/>` + counted +
      (what ? '' : white(17, under, SIDE, 26, 8) + text(45, under + 18, '×4 =', 15, ink) + placed(`<path fill-rule="evenodd" d="${TROPHY}"/>`, 65, under + 3, 20, ink)) +
      signAt();
  }

  // `held` is how many of this collector card the owner has; small cards drop the corner block.
  function face(card, { small = false, held } = {}) {
    const bg = COLOURS[card.colour];
    let art;
    if (small) art = draw(card.type, 30, 90, 140) + placed(SIGNS[card.colour], 16, 18, 50, '#fff');
    else art = draw(card.type, ...(card.type === 'mermaid' ? [58, 136, 116] : PER[card.type] ? [46, 114, 132] : DUO[card.type] ? [100, 168, 82] : [68, 148, 110])) + info(card.type, card.colour, held);
    return `<svg class="face" viewBox="0 0 200 290"><rect x="5" y="5" width="190" height="280" rx="18" fill="${bg}" stroke="#fff" stroke-width="10"/>${art}${count(card.type)}</svg>`;
  }

  // How many of this card are in the deck, bottom left.
  const count = type => `<text x="22" y="265" font-size="17" font-weight="800" fill="#fff">×${root.SSP.TYPES[type].count}</text>`;

  // The back: dunes folded from sand-coloured paper.
  const DUNES = [
    ['#f0dfbd', '0,0 200,0 200,150 0,150'],
    ['#e6cfa3', '0,128 62,104 118,132 0,176'], ['#dcc190', '62,104 118,132 200,112 200,96 150,112'],
    ['#ead5ad', '118,132 200,112 200,178 142,160'], ['#d9bc88', '0,176 118,132 142,160 70,196'],
    ['#e3ca9b', '142,160 200,178 200,226 128,206'], ['#cfae77', '70,196 142,160 128,206 46,236'],
    ['#dfc493', '0,176 70,196 46,236 0,222'], ['#d3b47f', '128,206 200,226 200,290 104,290'],
    ['#e1c897', '46,236 128,206 104,290 24,290'], ['#cba970', '0,222 46,236 24,290 0,290'],
  ].map(([fill, points]) => `<polygon points="${points}" fill="${fill}" stroke="${fill}" stroke-width=".8"/>`).join('');
  const back = () => `<svg class="face" viewBox="0 0 200 290" preserveAspectRatio="none">${DUNES}` +
    `<rect x="5" y="5" width="190" height="280" rx="18" fill="none" stroke="#fff" stroke-width="10"/></svg>`;

  // Dark silhouette for the card guide.
  const icon = type => `<svg viewBox="0 0 100 100">${draw(type, 0, 0, 100, 'flat', '#164877')}</svg>`;

  // The folded-paper picture on its own, for the rules screen.
  const symbol = type => `<svg viewBox="0 0 100 100">${draw(type, 0, 0, 100)}</svg>`;

  root.SSPCard = { face, back, icon, sign, symbol };
})(this);
