/* Game rules, no DOM. Works in the browser and in Node (for tests). */
(function (root) {
  'use strict';

  const TYPES = {
    crab:          { name: 'Crab',           count: 9, hint: 'Duo with Crab: take a card from a discard pile' },
    boat:          { name: 'Boat',           count: 8, hint: 'Duo with Boat: take another turn' },
    fish:          { name: 'Fish',           count: 7, hint: 'Duo with Fish: take the top deck card' },
    swimmer:       { name: 'Swimmer',        count: 5, hint: 'Duo with Shark (steal) or Jellyfish (block)' },
    shark:         { name: 'Shark',          count: 5, hint: 'Duo with Swimmer: steal a random card' },
    jellyfish:     { name: 'Jellyfish',      count: 2, hint: 'Duo with Swimmer: opponents draw just 1 card next turn' },
    lobster:       { name: 'Lobster',        count: 1, hint: 'Duo with Crab: look at 5 deck cards, take 1' },
    starfish:      { name: 'Starfish',       count: 3, hint: 'Makes any duo worth 3 pts, but cancels its effect' },
    shell:         { name: 'Shell',          count: 6, hint: '0 · 2 · 4 · 6 · 8 · 10' },
    octopus:       { name: 'Octopus',        count: 5, hint: '0 · 3 · 6 · 9 · 12' },
    penguin:       { name: 'Penguin',        count: 3, hint: '1 · 3 · 5' },
    sailor:        { name: 'Sailor',         count: 2, hint: '0 · 5' },
    seahorse:      { name: 'Seahorse',       count: 1, hint: '+1 to a collector set you hold' },
    lighthouse:    { name: 'Lighthouse',     count: 1, hint: '1 pt per Boat' },
    shoal:         { name: 'Shoal of fish',  count: 1, hint: '1 pt per Fish' },
    colony:        { name: 'Penguin colony', count: 1, hint: '2 pts per Penguin' },
    captain:       { name: 'Captain',        count: 1, hint: '3 pts per Sailor' },
    cast:          { name: 'Cast of crabs',  count: 1, hint: '1 pt per Crab' },
    mermaid:       { name: 'Mermaid',        count: 4, hint: 'Scores a colour group. All 4 win the game' },
  };

  // Totals come from the rules sheet. White includes the 4 mermaids.
  const COLOURS = {
    darkblue: 10, lightblue: 10, black: 9, yellow: 9, lightgreen: 7, white: 5,
    purple: 5, lightgrey: 4, lightorange: 3, lightpink: 3, orange: 1,
  };

  const SETS = {
    shell:   [0, 0, 2, 4, 6, 8, 10],
    octopus: [0, 0, 3, 6, 9, 12],
    penguin: [0, 1, 3, 5],
    sailor:  [0, 0, 5],
  };

  const TARGET = { 2: 40, 3: 35, 4: 30 };

  // The sheet does not say which card has which colour, so spread them evenly.
  function makeDeck() {
    const cards = [];
    const left = Object.assign({}, COLOURS);
    left.white -= TYPES.mermaid.count;
    let id = 0;
    for (const [type, info] of Object.entries(TYPES)) {
      const used = {};
      for (let i = 0; i < info.count; i++) {
        let colour = 'white';
        if (type !== 'mermaid') {
          colour = Object.keys(left)
            .filter(c => left[c] > 0)
            .sort((a, b) => (used[a] || 0) - (used[b] || 0) || left[b] - left[a])[0];
          left[colour]--;
          used[colour] = (used[colour] || 0) + 1;
        }
        cards.push({ id: id++, type, colour });
      }
    }
    return cards;
  }

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- scoring ---------- */

  function countTypes(cards) {
    const n = {};
    for (const t in TYPES) n[t] = 0;
    for (const c of cards) n[c.type]++;
    return n;
  }

  function colourGroups(cards) {
    const g = {};
    for (const c of cards) g[c.colour] = (g[c.colour] || 0) + 1;
    return Object.values(g).sort((a, b) => b - a);
  }

  function colourBonus(cards) {
    return colourGroups(cards)[0] || 0;
  }

  function score(cards) {
    const n = countTypes(cards);
    const parts = [];
    const add = (label, pts) => { if (pts) parts.push({ label, pts }); };

    const lob = Math.min(n.lobster, n.crab);
    const duos = lob + Math.floor((n.crab - lob) / 2) +
      Math.floor(n.boat / 2) + Math.floor(n.fish / 2) +
      Math.min(n.swimmer, n.shark + n.jellyfish);
    add('Duos', duos);
    add('Starfish', 2 * Math.min(duos, n.starfish));

    const setPts = t => SETS[t][Math.min(n[t], SETS[t].length - 1)];
    let best = 0;
    for (const t in SETS) {
      add(TYPES[t].name, setPts(t));
      if (n.seahorse && n[t] > 0 && n[t] < SETS[t].length - 1) {
        best = Math.max(best, SETS[t][n[t] + 1] - SETS[t][n[t]]);
      }
    }
    add('Seahorse', best);

    add('Lighthouse', n.lighthouse * n.boat);
    add('Shoal of fish', n.shoal * n.fish);
    add('Penguin colony', n.colony * n.penguin * 2);
    add('Captain', n.captain * n.sailor * 3);
    add('Cast of crabs', n.cast * n.crab);

    add('Mermaids', colourGroups(cards).slice(0, n.mermaid).reduce((a, b) => a + b, 0));

    return { total: parts.reduce((s, p) => s + p.pts, 0), parts };
  }

  /* ---------- duos ---------- */

  function duoKind(a, b) {
    const k = [a.type, b.type].sort().join('+');
    return {
      'crab+crab': 'crab', 'boat+boat': 'boat', 'fish+fish': 'fish',
      'shark+swimmer': 'shark', 'jellyfish+swimmer': 'jellyfish', 'crab+lobster': 'lobster',
    }[k] || null;
  }

  function availableDuos(hand) {
    const out = [];
    const seen = new Set();
    for (let i = 0; i < hand.length; i++) {
      for (let j = i + 1; j < hand.length; j++) {
        const kind = duoKind(hand[i], hand[j]);
        if (kind && !seen.has(kind)) {
          seen.add(kind);
          out.push({ kind, cards: [hand[i], hand[j]] });
        }
      }
    }
    return out;
  }

  /* ---------- game ---------- */

  class Game {
    constructor(names, rng = Math.random) {
      this.rng = rng;
      this.players = names.map(name => ({
        name, hand: [], played: [], total: 0, last: 0, blocked: false,
      }));
      this.target = TARGET[names.length];
      this.log = [];
      this.round = 0;
      this.startRound(0);
    }

    get current() { return this.players[this.turn]; }
    cardsOf(p) { return p.hand.concat(p.played); }
    points(p) { return score(this.cardsOf(p)).total; }
    say(msg) { this.log.push(msg); }

    startRound(starter) {
      this.round++;
      this.deck = shuffle(makeDeck(), this.rng);
      this.piles = [[this.deck.pop()], [this.deck.pop()]];
      for (const p of this.players) { p.hand = []; p.played = []; p.blocked = false; }
      this.known = new Set();   // ids of hand cards that everyone has seen
      this.searchedBy = new Map();   // for cards in a pile searched with crabs: who still knows them
      this.lastChance = null;
      this.result = null;
      this.extraTurns = 0;
      this.say(`— Round ${this.round} —`);
      this.startTurn(starter);
    }

    startTurn(i) {
      this.turn = i;
      this.phase = 'take';
      this.drawn = [];
    }

    expect(phase) {
      if (this.phase !== phase) throw new Error(`Expected phase ${phase}, got ${this.phase}`);
    }

    canTakeDiscard(i) {
      if (this.phase !== 'take' || !this.piles[i].length) return false;
      return !this.current.blocked || !this.deck.length;
    }

    give(card) {
      const p = this.current;
      p.hand.push(card);
      if (countTypes(this.cardsOf(p)).mermaid === 4) {
        this.phase = 'gameOver';
        this.result = { type: 'mermaids', winner: this.turn };
        this.say(`${p.name} collected all 4 mermaids and wins!`);
      }
    }

    /* step 1: take a card */

    draw() {
      this.expect('take');
      if (!this.deck.length) throw new Error('Deck is empty');
      if (this.current.blocked) {
        this.phase = 'play';
        this.say(`${this.current.name} drew 1 card (jellyfish).`);
        return this.give(this.deck.pop());
      }
      this.drawn = this.deck.splice(-2).reverse();
      this.phase = 'keep';
    }

    // Which piles may receive the rejected card: an empty pile has priority.
    discardTargets() {
      const empty = [0, 1].filter(i => !this.piles[i].length);
      return empty.length ? empty : [0, 1];
    }

    keep(cardId, pile) {
      this.expect('keep');
      const kept = this.drawn.find(c => c.id === cardId);
      if (!kept) throw new Error('Card was not drawn');
      const other = this.drawn.find(c => c !== kept);
      if (other) {
        if (!this.discardTargets().includes(pile)) throw new Error('Must discard on the empty pile');
        this.piles[pile].push(other);
      }
      this.drawn = [];
      this.phase = 'play';
      this.say(`${this.current.name} drew from the deck` +
        (other ? ` and discarded ${TYPES[other.type].name}.` : '.'));
      this.give(kept);
    }

    takeDiscard(i) {
      if (!this.canTakeDiscard(i)) throw new Error('Cannot take from that pile');
      const card = this.piles[i].pop();
      this.known.add(card.id);
      this.phase = 'play';
      this.say(`${this.current.name} took ${TYPES[card.type].name} from pile ${i + 1}.`);
      this.give(card);
    }

    // Only reachable when the deck and both piles are empty.
    canSkipTake() {
      return this.phase === 'take' && !this.deck.length && !this.piles[0].length && !this.piles[1].length;
    }
    skipTake() {
      if (!this.canSkipTake()) throw new Error('There is a card to take');
      this.phase = 'play';
    }

    /* step 2: play duos */

    sharkTargets() {
      return this.players.map((_, i) => i).filter(i => i !== this.turn && this.players[i].hand.length);
    }

    playDuo(ids, target) {
      this.expect('play');
      const p = this.current;
      if (p.blocked) throw new Error('Blocked by a jellyfish');
      const cards = ids.map(id => p.hand.find(c => c.id === id));
      if (cards.some(c => !c) || new Set(ids).size !== ids.length) throw new Error('Card not in hand');
      const [a, b, star] = cards;
      const kind = b && duoKind(a, b);
      if (!kind || cards.length > 3 || (star && star.type !== 'starfish')) throw new Error('Not a duo');
      if (kind === 'shark' && !star && this.sharkTargets().length && !this.sharkTargets().includes(target)) {
        throw new Error('Pick a player to steal from');
      }
      p.hand = p.hand.filter(c => !ids.includes(c.id));
      p.played.push(...cards);
      this.say(`${p.name} played ${cards.map(c => TYPES[c.type].name).join(' + ')}.`);

      // A starfish makes a trio: more points, but the duo's effect is lost.
      if (star) return { kind };

      if (kind === 'boat') this.extraTurns++;
      if (kind === 'fish' && this.deck.length) this.give(this.deck.pop());
      if (kind === 'crab' && this.piles.some(x => x.length)) {
        this.phase = 'crab';
        this.opened = null;
        // With only one pile left there is nothing to choose.
        if (!this.piles.every(x => x.length)) this.openPile(this.piles.findIndex(x => x.length));
      }
      if (kind === 'lobster' && this.deck.length) {
        this.drawn = this.deck.splice(-5);
        this.phase = 'lobster';
      }
      if (kind === 'jellyfish') {
        this.players.forEach((o, i) => { if (i !== this.turn) o.blocked = true; });
      }
      if (kind === 'shark' && this.sharkTargets().length) {
        const victim = this.players[target];
        const [card] = victim.hand.splice(Math.floor(this.rng() * victim.hand.length), 1);
        this.say(`${p.name} stole a card from ${victim.name}.`);
        // Nobody else sees which card went, so what was known of that hand no longer holds,
        // unless it lies open after LAST CHANCE.
        this.known.delete(card.id);
        if (this.lastChance?.caller !== target) for (const c of victim.hand) this.known.delete(c.id);
        this.give(card);
        return { kind, card, victim: target };
      }
      return { kind };
    }

    // Crabs let you look through one pile only: once opened, the card must come from it.
    openPile(i) {
      this.expect('crab');
      if (!this.piles[i]?.length) throw new Error('That pile is empty');
      if (this.opened != null && this.opened !== i) throw new Error('You already chose the other pile');
      this.opened = i;
    }

    crabTake(pile, cardId) {
      this.openPile(pile);
      const at = this.piles[pile].findIndex(c => c.id === cardId);
      if (at < 0) throw new Error('Card not in that pile');
      const [card] = this.piles[pile].splice(at, 1);
      // The others did not see which card went.
      for (const c of this.piles[pile]) this.searchedBy.set(c.id, this.turn);
      this.phase = 'play';
      this.say(`${this.current.name} searched pile ${pile + 1} and took a card.`);
      this.give(card);
    }

    lobsterTake(cardId) {
      this.expect('lobster');
      const card = this.drawn.find(c => c.id === cardId);
      if (!card) throw new Error('Card was not revealed');
      this.deck.push(...this.drawn.filter(c => c !== card));
      shuffle(this.deck, this.rng);
      this.drawn = [];
      this.phase = 'play';
      this.give(card);
    }

    /* step 3: end the turn or the round */

    canEndRound() {
      return this.phase === 'play' && !this.lastChance && !this.current.blocked &&
        this.points(this.current) >= 7;
    }

    endTurn(call) {
      this.expect('play');
      const p = this.current;
      if (call && !this.canEndRound()) throw new Error('Cannot end the round now');
      if (call === 'stop') {
        this.say(`${p.name} says STOP!`);
        return this.finishRound('stop', this.turn);
      }
      if (call === 'last') {
        this.say(`${p.name} says LAST CHANCE!`);
        this.lastChance = { caller: this.turn, left: this.players.length - 1 };
        this.extraTurns = 0;
        for (const c of p.hand) this.known.add(c.id);   // the caller's hand is shown
        p.blocked = false;
        return this.startTurn((this.turn + 1) % this.players.length);
      }
      p.blocked = false;

      if (!this.deck.length && !this.lastChance) return this.finishRound('empty', this.turn);
      if (this.extraTurns > 0) {
        this.extraTurns--;
        this.say(`${p.name} takes another turn.`);
        return this.startTurn(this.turn);
      }
      if (this.lastChance && --this.lastChance.left === 0) {
        return this.finishRound('last', this.lastChance.caller);
      }
      this.startTurn((this.turn + 1) % this.players.length);
    }

    finishRound(type, ender) {
      const rows = this.players.map(p => {
        const cards = this.cardsOf(p);
        const s = score(cards);
        return { points: s.total, parts: s.parts, bonus: colourBonus(cards), gained: 0 };
      });
      let callerWon = null;
      if (type === 'stop') rows.forEach(r => { r.gained = r.points; });
      if (type === 'last') {
        callerWon = rows.every(r => r.points <= rows[ender].points);
        rows.forEach((r, i) => {
          if (i === ender) r.gained = callerWon ? r.points + r.bonus : r.bonus;
          else r.gained = callerWon ? r.bonus : r.points;
        });
      }
      this.players.forEach((p, i) => { p.total += rows[i].gained; p.last = rows[i].gained; });

      this.result = { type, ender, rows, callerWon, winner: null };
      this.nextStarter = (ender + 1) % this.players.length;
      this.phase = 'roundEnd';
      if (type === 'empty') this.say('The deck ran out: nobody scores.');

      if (this.players.some(p => p.total >= this.target)) {
        const order = this.players.map((_, i) => i).sort((a, b) =>
          this.players[b].total - this.players[a].total || this.players[b].last - this.players[a].last);
        this.result.winner = order[0];
        this.phase = 'gameOver';
        this.say(`${this.players[order[0]].name} wins the game!`);
      }
    }

    nextRound() {
      this.expect('roundEnd');
      this.startRound(this.nextStarter);
    }
  }

  const api = { TYPES, COLOURS, TARGET, Game, makeDeck, score, colourBonus, countTypes, duoKind, availableDuos };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SSP = api;
})(this);
