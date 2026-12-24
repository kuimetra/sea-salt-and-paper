/* Computer opponents. They only use information a real player would have.
   For every move it could make, a computer player describes the position after it and asks a
   small neural network (model.js, trained by self-play in training/) for its chance of winning
   the game from there. It plays the best one. training/ has the same code in Python. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined';
  const SSP = node ? require('./engine.js') : root.SSP;
  if (node) require('./model.js');
  const { TYPES, COLOURS, makeDeck, score, colourBonus, duoKind } = SSP;

  const T = Object.keys(TYPES), C = Object.keys(COLOURS);
  const typeAt = Object.fromEntries(T.map((t, i) => [t, i]));
  const colourAt = Object.fromEntries(C.map((c, i) => [c, i]));
  const DUO_TYPES = 7;                       // crab .. lobster
  const MOVES = ['draw', 'play', 'crab', 'lobster', 'fish', 'steal1', 'steal2', 'steal3', 'end', 'stop', 'last'];

  /* ---------- the network ---------- */

  const layers = root.SSPModel || globalThis.SSPModel;
  const [w1, b1, w2, b2, w3, b3] = layers.map(({ scale, data }) => {
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    return Float32Array.from(new Int16Array(bytes.buffer), v => v * scale);
  });

  function layer(x, w, b) {
    const out = Float64Array.from(b), n = b.length;
    x.forEach((v, i) => {
      if (v) for (let j = 0; j < n; j++) out[j] += v * w[i * n + j];
    });
    return out;
  }
  const relu = x => x.map(v => Math.max(0, v));
  const value = x => 1 / (1 + Math.exp(-layer(relu(layer(relu(layer(x, w1, b1)), w2, b2)), w3, b3)[0]));

  /* ---------- describing a position ---------- */

  /* Like people, computer players forget. What lies open they always see, but a card buried in a
     pile, or one somebody took a while ago, slips their mind after a random time: on average
     MEMORY entries of the game log, which is roughly one per turn of any player. */
  const MEMORY = 10;
  const memories = new WeakMap();           // game -> this round's, per player: card id -> when it is forgotten

  function remembers(game, me, memory) {
    if (memories.get(game)?.round !== game.round) {
      memories.set(game, { round: game.round, players: game.players.map(() => new Map()) });
    }
    const mine = memories.get(game).players[me], now = game.log.length;
    const lookAgain = c => mine.set(c.id, now - memory * Math.log(1 - Math.random()));
    game.piles.forEach((pile, i) => {
      const open = game.phase === 'crab' && game.turn === me && game.opened === i;
      (open ? pile : pile.slice(-1)).forEach(lookAgain);
    });
    if (game.lastChance) game.players[game.lastChance.caller].hand.forEach(lookAgain);
    return c => {
      if (!mine.has(c.id)) lookAgain(c);
      return mine.get(c.id) >= now;
    };
  }

  // What player `me` can see or still remembers. Moves are tried out on copies of this.
  function view(game, me, memory) {
    const recalls = remembers(game, me, memory);
    // Whoever did not search a pile cannot know what is left below its top card.
    const inPile = (c, i, pile) => recalls(c) &&
      (i === pile.length - 1 || (game.searchedBy.get(c.id) ?? me) === me);
    return {
      n: game.players.length, me, target: game.target,
      hand: game.players[me].hand.slice(),
      played: game.players.map(p => p.played.slice()),
      known: game.players.map((p, i) => (i === me ? [] : p.hand.filter(c => game.known.has(c.id) && recalls(c)))),
      held: game.players.map(p => p.hand.length),
      total: game.players.map(p => p.total),
      blocked: game.players.map(p => p.blocked),
      piles: game.piles.map(p => p.filter(inPile)),
      deck: game.deck.length,
      extra: game.extraTurns,
      caller: game.lastChance ? game.lastChance.caller : -1,
      left: game.lastChance ? game.lastChance.left : 0,
    };
  }

  const tally = (cards, index, key, size) => {
    const n = new Array(size).fill(0);
    for (const c of cards) n[index[c[key]]]++;
    return n;
  };
  const types = cards => tally(cards, typeAt, 'type', T.length);
  const colours = cards => tally(cards, colourAt, 'colour', C.length);
  const over = (list, by) => list.map(v => v / by);

  // The network's inputs, in the order of `features` in training/features.py.
  function features(v, move) {
    const own = v.hand.concat(v.played[v.me]);
    const points = score(own).total, total = v.total[v.me];
    const x = [
      ...over(types(own), 3), ...over(types(v.hand).slice(0, DUO_TYPES), 3), ...over(colours(own), 4),
      points / 10, points >= 7, colourBonus(own) / 5, total / v.target, (total + points) / v.target,
      total + points >= v.target, v.blocked[v.me], v.extra,
    ];
    for (const pile of v.piles) {
      const top = pile[pile.length - 1];
      x.push(pile.length / 10,
        top ? (score(own.concat(top)).total - points) / 5 : 0,
        top ? own.concat(top).filter(c => c.colour === top.colour).length / 4 : 0,
        ...over(types(pile), 2), ...types(top ? [top] : []));
    }
    const seen = new Set([].concat(own, ...v.piles, ...v.played, ...v.known).map(c => c.id));
    const unseen = DECK.filter(c => !seen.has(c.id));
    x.push(...over(types(unseen), 3), ...over(colours(unseen), 5),
      v.deck / 60, v.deck === 0, v.deck <= 2 * v.n, v.caller >= 0, v.caller === v.me, v.left / 3);
    let top = 0;
    for (let d = 1; d <= 3; d++) {
      if (d >= v.n) { x.push(...new Array(8 + DUO_TYPES + T.length).fill(0)); continue; }
      const q = (v.me + d) % v.n;
      const cards = v.played[q].concat(v.known[q]);
      const s = score(cards).total;
      top = Math.max(top, s);
      x.push(1, v.held[q] / 10, s / 10, colourBonus(cards) / 5, v.blocked[q], v.total[q] / v.target,
        v.caller === q, v.total[q] + s >= v.target,
        ...over(types(v.played[q]).slice(0, DUO_TYPES), 2), ...over(types(v.known[q]), 2));
    }
    x.push(...MOVES.map(m => m === move), ...[2, 3, 4].map(n => n === v.n), (points - top) / 10);
    return x.map(Number);
  }
  const DECK = makeDeck();

  /* ---------- the moves ---------- */

  // Every move now possible, as { v: what it leads to, move, run }.
  function options(game, memory = MEMORY) {
    const me = game.turn, p = game.current;
    const now = view(game, me, memory);
    const out = [];
    const add = (move, run, change) => {
      const v = Object.assign({}, now, {
        hand: now.hand.slice(), played: now.played.map(x => x.slice()),
        piles: now.piles.map(x => x.slice()), blocked: now.blocked.slice(),
      });
      if (change) change(v);
      out.push({ v, move, run });
    };

    if (game.phase === 'take') {
      if (game.deck.length) add('draw', () => game.draw());
      [0, 1].filter(i => game.canTakeDiscard(i))
        .forEach(i => add('play', () => game.takeDiscard(i), v => v.hand.push(v.piles[i].pop())));
    } else if (game.phase === 'keep') {
      for (const c of game.drawn) {
        const other = game.drawn.find(o => o !== c);
        for (const i of other ? game.discardTargets() : [0]) {
          add('play', () => game.keep(c.id, i), v => { v.hand.push(c); if (other) v.piles[i].push(other); });
        }
      }
    } else if (game.phase === 'crab') {
      // First choose a pile by what is remembered of it, then a card from all that is there.
      const run = (i, c) => () => (game.opened == null ? game.openPile(i) : game.crabTake(i, c.id));
      now.piles.forEach((pile, i) => (game.opened ?? i) === i && pile.forEach(c => add('play', run(i, c), v => {
        v.piles[i] = v.piles[i].filter(o => o !== c);
        v.hand.push(c);
      })));
    } else if (game.phase === 'lobster') {
      for (const c of game.drawn) {
        add('play', () => game.lobsterTake(c.id), v => { v.hand.push(c); v.deck += game.drawn.length - 1; });
      }
    } else {
      add('end', () => game.endTurn());
      if (game.canEndRound()) {
        add('stop', () => game.endTurn('stop'));
        add('last', () => game.endTurn('last'));
      }
      if (!p.blocked) duos(p.hand).forEach(([a, b]) => {
        const kind = duoKind(a, b);
        const lay = v => {
          v.hand = v.hand.filter(c => c !== a && c !== b);
          v.played[me].push(a, b);
          if (kind === 'boat') v.extra++;
          if (kind === 'jellyfish') v.blocked = v.blocked.map((x, i) => i !== me || x);
        };
        const play = target => () => game.playDuo([a.id, b.id], target);
        const targets = kind === 'shark' ? game.sharkTargets() : [];
        if (targets.length) return targets.forEach(q => add(`steal${(q - me + now.n) % now.n}`, play(q), lay));
        const pending = (kind === 'crab' && game.piles.some(x => x.length)) ||
          (['fish', 'lobster'].includes(kind) && game.deck.length);
        add(pending ? kind : 'play', play(), lay);
      });
    }
    return out;
  }

  // One pair of cards for each different duo in hand (a shark and a jellyfish duo differ).
  function duos(hand) {
    const found = {};
    hand.forEach((a, i) => hand.slice(i + 1).forEach(b => {
      const kind = duoKind(a, b);
      if (kind && !found[kind]) found[kind] = [a, b];
    }));
    return Object.values(found);
  }

  // People misjudge close calls: every estimated chance of winning is off by about this much,
  // so clearly better moves are still found. This is for two players; with more, each has a
  // smaller chance to begin with, and the error shrinks to match.
  const MISJUDGE = .02;
  const bell = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

  // Performs one visible action for the current player.
  function step(game, memory = MEMORY, misjudge = MISJUDGE) {
    if (game.canSkipTake()) return game.skipTake();
    const rated = options(game, memory).map(o => ({ run: o.run, chance: value(features(o.v, o.move)) + misjudge * 2 / game.players.length * bell() }));
    return rated.reduce((best, o) => (o.chance > best.chance ? o : best)).run();
  }

  const api = { step, options, features, value };
  if (node) module.exports = api;
  else root.SSPAI = api;
})(this);
