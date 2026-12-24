/* Computer opponent. It only uses information a real player would have. */
(function (root) {
  'use strict';
  const SSP = typeof module !== 'undefined' ? require('./engine.js') : root.SSP;
  const { score, colourBonus, countTypes, duoKind, availableDuos } = SSP;

  // How much a card is worth to this hand: points now plus future potential.
  function value(card, cards) {
    const gain = score(cards.concat(card)).total - score(cards).total;
    let potential = 0;
    if (cards.some(c => duoKind(c, card))) potential += 0.8;
    const n = countTypes(cards);
    if (['shell', 'octopus', 'penguin', 'sailor'].includes(card.type)) potential += 0.6 + 0.4 * n[card.type];
    if (card.type === 'mermaid') potential += 1.5 + n.mermaid;
    potential += 0.3 * (colourBonus(cards.concat(card)) - colourBonus(cards));
    return gain + potential;
  }

  const bestOf = (list, cards) =>
    list.reduce((best, c) => (!best || value(c, cards) > value(best, cards) ? c : best), null);

  // Performs one visible action for the current player.
  function step(game) {
    const p = game.current;
    const cards = game.cardsOf(p);

    if (game.phase === 'take') {
      if (game.canSkipTake()) return game.skipTake();
      const options = [0, 1].filter(i => game.canTakeDiscard(i))
        .map(i => ({ i, v: value(game.piles[i][game.piles[i].length - 1], cards) }))
        .sort((a, b) => b.v - a.v);
      if (options.length && (options[0].v >= 1.6 || !game.deck.length)) return game.takeDiscard(options[0].i);
      return game.draw();
    }

    if (game.phase === 'keep') {
      const keep = bestOf(game.drawn, cards);
      const other = game.drawn.find(c => c !== keep);
      const next = game.players[(game.turn + 1) % game.players.length];
      const targets = game.discardTargets();
      let pile = targets[0];
      // Avoid covering a card the next player would like less than ours.
      if (other && targets.length === 2 && game.piles.every(x => x.length)) {
        const top = i => value(game.piles[i][game.piles[i].length - 1], next.played);
        pile = top(0) >= top(1) ? 0 : 1;
      }
      return game.keep(keep.id, pile);
    }

    if (game.phase === 'crab') {
      let best = null;
      game.piles.forEach((pile, i) => {
        for (const c of pile) {
          const v = value(c, cards);
          if (!best || v > best.v) best = { i, c, v };
        }
      });
      return game.crabTake(best.i, best.c.id);
    }

    if (game.phase === 'lobster') return game.lobsterTake(bestOf(game.drawn, cards).id);

    // phase 'play'
    if (!p.blocked) {
      const duo = availableDuos(p.hand)[0];
      if (duo) {
        const ids = duo.cards.map(c => c.id);
        const target = game.sharkTargets()
          .sort((a, b) => game.players[b].total - game.players[a].total)[0];
        return game.playDuo(ids, target);
      }
    }
    if (game.canEndRound()) {
      const mine = game.points(p);
      const threat = Math.max(...game.players.filter(o => o !== p)
        .map(o => score(o.played).total + o.hand.length * 0.9));
      if (mine >= threat + 2) return game.endTurn('last');
      if (mine >= 9 || game.deck.length < 12 || threat >= 7) return game.endTurn('stop');
    }
    return game.endTurn();
  }

  const api = { step, value };
  if (typeof module !== 'undefined') module.exports = api;
  else root.SSPAI = api;
})(this);
