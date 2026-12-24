/* Browser interface. The human is always player 0. */
(function () {
  'use strict';
  const { TYPES, Game, score, colourBonus, duoKind, availableDuos } = SSP;
  // Computer players take their time, a little longer when there is something to weigh up.
  function thinkingTime() {
    const { phase, current: p } = game;
    const choice = phase === 'play' ? game.canEndRound() || (!p.blocked && availableDuos(p.hand).length > 0) : true;
    return choice ? 1000 + Math.random() * 900 : 750 + Math.random() * 250;
  }

  const colourName = c => c.replace(/^(light|dark)/, '$1 ');

  const $ = id => document.getElementById(id);
  const modal = $('modal');
  let game = null;
  let selected = [];
  let timer = null;
  let notice = '';

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k.startsWith('on')) node[k] = v;
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    node.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
    return node;
  }

  const button = (text, onclick, cls, key) =>
    el('button', { onclick, class: cls, 'data-hot': key }, text);

  function cardEl(card, opts = {}) {
    const t = TYPES[card.type];
    const node = el('div', {
      class: ['card', `c-${card.colour}`, opts.small && 'small', opts.onclick && 'click', opts.selected && 'selected']
        .filter(Boolean).join(' '),
      title: `${t.name} (${card.colour}): ${t.hint}`,
      onclick: opts.onclick,
    });
    node.dataset.card = card.id;
    node.innerHTML = SSPCard.face(card, opts);
    return node;
  }

  function backEl(label, small, onclick, key) {
    const node = el('div', { class: `card back${small ? ' small' : ''}${onclick ? ' click' : ''}`, onclick, 'data-hot': key });
    node.innerHTML = SSPCard.back();
    node.append(label);
    return node;
  }

  // The edges of the cards below the top one, so a pile looks like a pile.
  const edges = size => el('div', { class: 'edges' },
    Array.from({ length: Math.min(3, Math.max(0, size - 1)) }, () => el('i')));

  // Run a move, then redraw. Rule violations are shown instead of crashing.
  function act(fn) {
    try { notice = ''; fn(); } catch (e) { notice = e.message; }
    selected = selected.filter(id => game.players[0].hand.some(c => c.id === id));
    render();
  }

  const myTurn = () => game.turn === 0;

  // Would you have anything left to decide this turn, once you also hold `extra`?
  function choicesLeft(...extra) {
    const me = game.players[0];
    if (me.blocked) return false;
    return availableDuos(me.hand.concat(extra)).length > 0 ||
      (!game.lastChance && score(game.cardsOf(me).concat(extra)).total >= 7);
  }

  // Your own move; the turn then ends by itself if nothing is left to decide.
  const actAndEnd = fn => act(() => {
    fn();
    if (myTurn() && game.phase === 'play' && !choicesLeft()) game.endTurn();
  });

  const GROUPS = [
    ['Duos', ['crab', 'boat', 'fish', 'swimmer', 'shark', 'jellyfish', 'lobster', 'starfish']],
    ['Collectors', ['shell', 'octopus', 'penguin', 'sailor', 'seahorse']],
    ['Multipliers', ['lighthouse', 'shoal', 'colony', 'captain', 'cast']],
    ['Mermaids', ['mermaid']],
  ];
  const ORDER = GROUPS.flatMap(g => g[1]);

  const meter = p => el('div', { class: 'meter' },
    el('div', { style: `width:${Math.min(100, 100 * p.total / game.target)}%` }));

  function renderGuide() {
    const mine = SSP.countTypes(game ? game.cardsOf(game.players[0]) : []);
    $('guide').replaceChildren(...GROUPS.flatMap(([title, types]) => [
      el('h2', {}, `${title} · ${types.reduce((n, t) => n + TYPES[t].count, 0)}`),
      ...types.map(type => {
        const row = el('div', { class: `entry${mine[type] ? ' have' : ''}` });
        row.innerHTML = SSPCard.icon(type) +
          `<span><b>${TYPES[type].name}</b><small>${TYPES[type].hint}</small></span>` +
          `<em>${mine[type] ? `<u>${mine[type]} yours</u>` : ''}×${TYPES[type].count}</em>`;
        return row;
      }),
    ]), el('h2', {}, 'Colours'), ...Object.entries(SSP.COLOURS).map(([c, n]) => {
      const row = el('div', { class: 'entry' });
      row.innerHTML = `<span class="swatch c-${c}">${SSPCard.sign(c)}</span><span><b>${colourName(c)}</b></span><em>×${n}</em>`;
      return row;
    }));
  }

  // Cards and Log are switched on separately and stay open; the choice is remembered.
  const open = { guideBox: false, logBox: false };
  try { Object.assign(open, JSON.parse(localStorage.getItem('ssp-panels'))); } catch (e) { /* storage blocked */ }

  // On phones they slide over the table instead: one at a time, and closed to begin with.
  const small = window.matchMedia('(max-width: 640px), (max-height: 500px)');
  if (small.matches) open.guideBox = open.logBox = false;

  function showPanels() {
    $('guideBox').hidden = !open.guideBox;
    $('logBox').hidden = !open.logBox;
    $('drawer').hidden = !open.guideBox && !open.logBox;
    $('tabCards').classList.toggle('on', open.guideBox);
    $('tabLog').classList.toggle('on', open.logBox);
    $('last').hidden = open.logBox;
  }

  function togglePanel(name) {
    open[name] = !open[name];
    if (small.matches) open[name === 'guideBox' ? 'logBox' : 'guideBox'] = false;
    else try { localStorage.setItem('ssp-panels', JSON.stringify(open)); } catch (e) { /* storage blocked */ }
    showPanels();
    fit();
  }

  // Make the cards as large as they can be without the table needing to scroll.
  function fit() {
    const main = document.querySelector('main');
    const root = document.documentElement.style;
    const phone = window.innerWidth <= 640;
    // Upright phones: the hand is a fan as wide as the screen, in two rows once it gets long
    // (later on short screens, where height is what is missing).
    const oneRow = window.innerHeight < 680 ? 11 : 8;
    const fan = size => {
      const row = main.querySelector('.hand'), n = row ? row.children.length : 0;
      if (!n) return;
      const perRow = n > oneRow ? Math.ceil(n / 2) : n;
      const step = perRow > 1 ? Math.min(size + 6, (row.clientWidth - size) / (perRow - 1)) : 0;
      row.style.gridTemplateColumns = perRow > 1 ? `repeat(${perRow - 1}, ${step}px) ${size}px` : `${size}px`;
    };
    // Opponents' cards squeeze together instead of spilling out of their box.
    if (phone) for (const row of $('opponents').querySelectorAll('.row')) {
      const backs = row.querySelectorAll('.card.back').length;
      const cards = row.querySelectorAll('.card').length - backs;
      const room = row.clientWidth - 27 - (backs ? 25 + 4 * (backs - 1) : 0);
      row.style.setProperty('--step', `${Math.min(14, room / Math.max(1, cards - 1))}px`);
    }
    let low = phone || window.innerHeight < 500 ? 38 : 48, high = phone ? 116 : 260;
    for (let i = 0; i < 9; i++) {
      const size = (low + high) / 2;
      root.setProperty('--card', `${size}px`);
      if (phone) fan(size);
      const hand = main.querySelector('.hand');
      const fits = main.scrollHeight <= main.clientHeight && main.scrollWidth <= main.clientWidth &&
        (!hand || hand.scrollWidth <= hand.clientWidth);
      if (fits) low = size; else high = size;
    }
    root.setProperty('--card', `${Math.floor(low)}px`);
    if (phone) fan(Math.floor(low));
  }

  // The two drawn cards are placed by dragging (or clicking): one to a pile, one to your hand.
  let dragged = null;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  // Shortcuts are shown only where there is a keyboard: not on phones and tablets,
  // until a key is pressed there after all.
  let keyboard = window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  document.body.classList.toggle('keyboard', keyboard);

  // Browsers' own drag and drop is unreliable under a finger, so touch gets its own.
  function fingerDrag(node, card) {
    node.setAttribute('data-drag', '');
    node.onpointerdown = e => {
      if (e.pointerType === 'mouse') return;
      let ghost = null, over = null;
      const zoneAt = ev => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.drop') || null;
      try { node.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ }
      node.onpointermove = ev => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 10) return;
          ghost = node.cloneNode(true);
          ghost.classList.add('ghost');
          ghost.style.width = `${node.offsetWidth}px`;
          ghost.style.height = `${node.offsetHeight}px`;
          document.body.append(ghost);
          document.body.classList.add('dragging');
        }
        ghost.style.left = `${ev.clientX - node.offsetWidth / 2}px`;
        ghost.style.top = `${ev.clientY - node.offsetHeight / 2}px`;
        const zone = zoneAt(ev);
        if (over && over !== zone) over.classList.remove('over');
        over = zone;
        if (over) over.classList.add('over');
      };
      node.onpointerup = node.onpointercancel = ev => {
        node.onpointermove = node.onpointerup = node.onpointercancel = null;
        if (!ghost) return;               // a plain tap: the click handler takes it
        ghost.remove();
        document.body.classList.remove('dragging');
        if (over) over.classList.remove('over');
        // A drag must not also count as a tap on the card.
        const swallow = c => c.stopImmediatePropagation();
        node.addEventListener('click', swallow, true);
        setTimeout(() => node.removeEventListener('click', swallow, true), 60);
        const zone = ev.type === 'pointerup' && zoneAt(ev);
        if (zone) { dropped = card.id; zone.takeCard(card.id); }
      };
    };
  }
  const keeping = () => myTurn() && game.phase === 'keep';
  const otherThan = id => game.drawn.find(c => c.id !== id);

  function draggable(node, card) {
    fingerDrag(node, card);
    node.draggable = !touch;
    node.ondragstart = e => {
      dragged = card.id;
      e.dataTransfer.setData('text/plain', String(card.id));
      e.dataTransfer.effectAllowed = 'move';
      document.body.classList.add('dragging');
    };
    node.ondragend = () => { dragged = null; document.body.classList.remove('dragging'); };
    return node;
  }

  function dropZone(node, onDrop) {
    node.classList.add('drop');
    node.takeCard = onDrop;
    node.ondragover = e => { if (dragged != null) { e.preventDefault(); node.classList.add('over'); } };
    node.ondragleave = e => { if (!node.contains(e.relatedTarget)) node.classList.remove('over'); };
    node.ondrop = e => {
      e.preventDefault();
      const id = dragged;
      dragged = null;
      document.body.classList.remove('dragging');
      if (id != null) { dropped = id; onDrop(id); }
    };
    return node;
  }

  // Keep `keepId`; the other drawn card, if any, goes to `pile`.
  function finishKeep(keepId, pile) {
    keepChoice = null;
    parked = null;
    actAndEnd(() => game.keep(keepId, pile));
  }

  // Nothing is final until Confirm, so placing only records where each drawn card is.
  // Moving the card from the hand to a pile (or back) swaps the two.
  function takeDrawn(id) {
    if (game.drawn.length < 2) return finishKeep(id, 0);
    if (parked?.id === id) parked = keepChoice != null ? { id: keepChoice, pile: parked.pile } : null;
    keepChoice = id;
    render();
  }

  function discardDrawn(id, pile) {
    if (keepChoice === id) keepChoice = parked ? parked.id : null;
    else if (parked && parked.id !== id) keepChoice = parked.id;
    parked = { id, pile };
    render();
  }

  // A card taken from a pile is also held until Confirm; null puts it back.
  function holdPile(i) {
    holding = i;
    notice = '';
    render();
  }
  const heldCard = () => holding == null ? null : game.piles[holding][game.piles[holding].length - 1];

  function drawnStack() {
    const shown = game.drawn.filter(c => c.id !== keepChoice && c.id !== parked?.id);
    return el('div', { class: 'stack' },
      el('div', { class: 'drawn' }, shown.length ? null : el('div', { class: 'card empty' }), shown.map(c => {
        const node = draggable(cardEl(c, { onclick: () => takeDrawn(c.id) }), c);
        if (game.drawn.length < 2) node.setAttribute('data-enter', '');
        return node;
      })),
      edges(0),
      el('span', { class: 'label' }, 'Drawn'));
  }

  // Once you have chosen a card, five quiet seconds confirm it and end your turn.
  const IDLE_SECONDS = 5;
  let idleTimer = null, idleLeft = 0, idleRun = null, idleButton = null;

  function stopIdle() {
    clearTimeout(idleTimer);
    idleRun = null;
  }

  function startIdle(button, run) {
    clearTimeout(idleTimer);
    idleButton = button;
    idleRun = run;
    idleLeft = IDLE_SECONDS;
    idleButton.textContent = `${idleButton.dataset.label} · ${idleLeft}`;
    idleTimer = setTimeout(tickIdle, 1000);
  }

  function tickIdle() {
    // Holding a card mid-drag counts as doing something.
    if (document.body.classList.contains('dragging')) return startIdle(idleButton, idleRun);
    if (--idleLeft <= 0) {
      const run = idleRun;
      stopIdle();
      return run();
    }
    idleButton.textContent = `${idleButton.dataset.label} · ${idleLeft}`;
    idleTimer = setTimeout(tickIdle, 1000);
  }

  const restartIdle = () => { if (idleRun) startIdle(idleButton, idleRun); };
  document.addEventListener('pointerdown', restartIdle);
  document.addEventListener('keydown', restartIdle);

  const endIfPlaying = () => { if (myTurn() && game.phase === 'play') act(() => game.endTurn()); };

  function countDown(label, run) {
    const node = [...$('prompt').querySelectorAll('button')].find(b => b.textContent === label);
    if (!node) return;
    node.dataset.label = label;
    startIdle(node, run);
  }

  function render() {
    clearTimeout(timer);
    stopIdle();
    const rectBefore = measure();
    const me = game.players[0];

    $('status').replaceChildren(`Round ${game.round} · first to ${game.target}`, el('span', {}, ` · you ${me.total}`));

    $('opponents').replaceChildren(...game.players.slice(1).map((p, i) => {
      const reveal = ['roundEnd', 'gameOver'].includes(game.phase) ||
        (game.lastChance && game.lastChance.caller === i + 1);
      return el('div', { class: `seat${game.turn === i + 1 ? ' active' : ''}` },
        el('h3', {}, el('span', {}, p.name + (p.blocked ? ' (blocked)' : '')), el('span', {}, `${p.total} pts`)),
        meter(p),
        el('div', { class: 'row' }, el('span', { class: 'label' }, p.hand.length ? 'Hand' : 'No cards'),
          // One back per two cards, up to six: a sense of the size, not the exact count.
          reveal ? p.hand.map(c => cardEl(c, { small: true })) : Array.from({ length: Math.min(6, Math.ceil(p.hand.length / 2)) }, () => backEl('', true)),
          p.played.length ? el('span', { class: 'label played' }, 'Played') : null,
          p.played.map(c => cardEl(c, { small: true }))));
    }));

    const taking = myTurn() && game.phase === 'take';
    const canDraw = taking && game.deck.length;
    const deck = game.deck.length
      ? backEl(el('span', { class: 'left' }, `${game.deck.length} left`), false, canDraw ? () => { holding = null; act(() => game.draw()); } : null, canDraw ? 'd' : null)
      : el('div', { class: 'card empty' }, 'empty');
    $('centre').replaceChildren(
      keeping() ? drawnStack() : el('div', { class: 'stack' },
        deck, edges(game.deck.length),
        el('span', { class: 'label' }, canDraw ? `${touch ? 'Tap' : 'Click'}${keyboard ? ' or press D' : ' to draw'}` : 'Deck')),
      ...game.piles.map((pile, i) => {
        const top = pile[pile.length - 1];
        const search = top && myTurn() && game.phase === 'crab' && game.opened == null;
        const click = search ? () => act(() => game.openPile(i))
          : myTurn() && game.canTakeDiscard(i) ? () => holdPile(i) : null;
        const node = top && cardEl(top, { onclick: click });
        // The top card can also be dragged to your table.
        if (click) { node.setAttribute('data-hot', i + 1); if (!search) draggable(node, top); }
        let shown = top ? node : el('div', { class: 'card empty' }, 'empty');
        const open = keeping() && game.drawn.length === 2 && game.discardTargets().includes(i);
        const waiting = open && parked?.pile === i ? game.drawn.find(c => c.id === parked.id) : null;
        const ready = open && (keepChoice != null || parked != null);
        if (waiting) {
          shown = draggable(cardEl(waiting, { selected: true, onclick: () => { parked = null; render(); } }), waiting);
        } else if (ready) {
          shown.classList.add('click');
          shown.onclick = () => discardDrawn(parked ? parked.id : otherThan(keepChoice).id, i);
          shown.setAttribute('data-hot', i + 1);
        }
        // The card underneath stays face down until you confirm.
        const taken = taking && holding === i;
        // Taking the only card leaves the place empty, which still takes it back.
        if (taken && pile.length > 1) shown = backEl(el('span', { class: 'left' }, 'Taken'), false, () => holdPile(null), i + 1);
        else if (taken) {
          shown = el('div', { class: 'card empty click', onclick: () => holdPile(null) }, 'empty');
          shown.setAttribute('data-hot', i + 1);
        }
        const stack = el('div', { class: 'stack' },
          shown, edges(pile.length + (waiting ? 1 : 0) - (taken ? 1 : 0)),
          el('span', { class: 'label' }, `Pile ${i + 1}${keyboard && (click || ready) ? ` · press ${i + 1}` : ''}`));
        if (taken) return dropZone(stack, id => { if (id === top.id) holdPile(null); });
        return open ? dropZone(stack, id => discardDrawn(id, i)) : stack;
      }));

    const s = score(game.cardsOf(me));
    const playing = myTurn() && game.phase === 'play';
    const pairable = new Set(playing && !me.blocked
      ? me.hand.filter(a => me.hand.some(b => a !== b && duoKind(a, b))).map(c => c.id) : []);
    const held = SSP.countTypes(game.cardsOf(me));
    const pending = keeping() ? game.drawn.find(c => c.id === keepChoice) : taking ? heldCard() : null;
    const hand = me.hand.concat(pending || []).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
    $('me').replaceChildren(el('div', { class: `seat${myTurn() ? ' active' : ''}` },
      el('h3', {},
        el('span', {}, 'You' + (me.blocked ? ' (blocked by jellyfish)' : '')),
        el('span', {}, `${me.total} / ${game.target} pts`)),
      meter(me),
      el('div', { class: 'row' },
        el('span', { class: `chip big${s.total >= 7 ? ' ready' : ''}` }, `Card points ${s.total}`),
        el('span', { class: 'chip big' }, `Colour bonus ${colourBonus(game.cardsOf(me))}`),
        s.parts.map(p => el('span', { class: 'chip' }, `${p.label} +${p.pts}`))),
      el('div', { class: 'mine' },
        me.played.length ? el('div', { class: 'played-group' },
          el('span', { class: 'label' }, 'Played'),
          el('div', { class: 'row' }, me.played.map(c => cardEl(c, { small: true, held: held[c.type] })))) : null,
        el('div', { class: 'row hand' }, hand.map(c => {
          if (c === pending) {
            // Not final until the other card is on a pile; click to change your mind.
            const node = draggable(cardEl(c, { selected: true, onclick: () => { if (keeping()) keepChoice = null; else holding = null; render(); } }), c);
            return node;
          }
          const node = cardEl(c, {
            held: held[c.type],
            selected: selected.includes(c.id),
            onclick: playing && !me.blocked ? () => toggle(c.id) : null,
          });
          if (pairable.has(c.id)) node.classList.add('pair');
          return node;
        })))));
    if (keeping()) dropZone($('me').firstChild, takeDrawn);
    if (taking) dropZone($('me').firstChild, id => {
      const i = game.piles.findIndex((pile, n) => game.canTakeDiscard(n) && pile[pile.length - 1].id === id);
      if (i >= 0) holdPile(i);
    });

    renderPrompt();
    renderModal();
    renderGuide();
    $('last').textContent = game.log.slice(-2).join('  ·  ');

    $('log').replaceChildren(...game.log.slice(-60).reverse().map(m => el('li', {}, m)));
    fit();
    moveCards(rectBefore);

    if (!myTurn() && !['roundEnd', 'gameOver'].includes(game.phase)) {
      timer = setTimeout(computerStep, thinkingTime());
    }
  }

  const computerStep = () => act(() => SSPAI.step(game));

  /* Moving cards. Every redraw compares where each card was and is now; the ones that were
     drawn, taken or discarded glide there, whoever moved them. */

  let shown = null;         // what the last redraw showed: { game, round, spots }
  let dropped = null;       // a card you dragged is already in place

  // Where each card lies as you see it, so a card you hold but have not confirmed is in your hand.
  function cardSpots() {
    const spots = new Map();
    const put = (cards, spot) => cards.forEach(c => spots.set(c.id, spot));
    put(game.deck, 'deck');
    put(game.drawn, keeping() ? 'drawn' : 'deck');
    game.piles.forEach((pile, i) => put(pile, `pile${i}`));
    game.players.forEach((p, i) => { put(p.hand, `hand${i}`); put(p.played, 'played'); });
    if (keeping()) {
      if (parked) spots.set(parked.id, `pile${parked.pile}`);
      if (keepChoice != null) spots.set(keepChoice, 'hand0');
    }
    if (myTurn() && game.phase === 'take' && holding != null) spots.set(heldCard().id, 'hand0');
    return spots;
  }

  const slot = spot => $('centre').children[{ pile0: 1, pile1: 2 }[spot] || 0]?.querySelector('.card');
  const cardNode = id => document.querySelector(`:is(#modal .choices, #centre, #me) [data-card="${id}"]`);

  // Where the cards are on screen now. Called before a redraw, and used after it.
  function measure() {
    const cards = new Map(), slots = {};
    document.querySelectorAll(':is(#modal .choices, #centre, #me) [data-card]').forEach(node =>
      cards.set(Number(node.dataset.card), node.getBoundingClientRect()));
    for (const spot of ['deck', 'pile0', 'pile1']) slots[spot] = slot(spot)?.getBoundingClientRect();
    return (id, spot) => cards.get(id) || slots[spot] || slots.deck;
  }

  function moveCards(rectBefore) {
    const last = shown;
    shown = { game, round: game.round, spots: cardSpots() };
    const skip = dropped;
    dropped = null;
    if (last?.game !== game || last.round !== game.round) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cards = game.piles.flat().concat(game.drawn, ...game.players.map(p => p.hand));
    for (const card of cards) {
      const was = last.spots.get(card.id), is = shown.spots.get(card.id);
      // Cards stolen from a hand are not shown; your own hand counts only while you make up your mind.
      if (!was || was === is || is === 'deck' || card.id === skip || /^(played|hand[1-3])$/.test(was)) continue;
      if (was === 'hand0' && /^hand/.test(is)) continue;
      const from = rectBefore(card.id, was);
      if (!from) continue;
      if (/^hand[1-3]$/.test(is)) {
        // You see only a card taken from the top of a pile; drawing and searching are secret.
        const open = was.startsWith('pile') && game.known.has(card.id);
        const seat = $('opponents').children[is.slice(4) - 1];
        fly(open ? cardEl(card) : backEl(''), from, (seat.querySelector('.card') || seat).getBoundingClientRect(), true);
        continue;
      }
      const node = cardNode(card.id);
      if (!node) continue;
      const to = node.getBoundingClientRect();
      const hidden = node.animate([{ opacity: 0 }, { opacity: 0 }], FLIGHT);
      // Until it lands, the pile still shows the card below.
      const below = is.startsWith('pile') ? game.piles[is.slice(4)].filter(c => c !== card).pop() : null;
      const under = below ? place(cardEl(below), to) : null;
      if (under) under.style.zIndex = 49;
      fly(cardEl(card), from, to, false, () => { hidden.cancel(); under?.remove(); });
    }
  }

  const FLIGHT = 700;

  function place(node, rect) {
    node.classList.add('flying');
    node.removeAttribute('data-card');
    Object.assign(node.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    document.body.append(node);
    return node;
  }

  // Glides a copy of a card between two places; `vanish` for one that disappears into a hand.
  function fly(node, from, to, vanish, done) {
    place(node, from);
    const dx = to.left + to.width / 2 - from.left - from.width / 2;
    const dy = to.top + to.height / 2 - from.top - from.height / 2;
    const size = vanish ? .3 : to.width / from.width;
    node.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translateY(-14px) scale(1.05)', opacity: 1, offset: .25 },
      { transform: `translate(${dx}px, ${dy}px) scale(${size})`, opacity: vanish ? .3 : 1 },
    ], { duration: FLIGHT, easing: 'ease-in-out' }).onfinish = () => { node.remove(); done?.(); };
  }

  function toggle(id) {
    selected = selected.includes(id) ? selected.filter(x => x !== id) : selected.concat(id).slice(-3);
    notice = '';
    render();
  }

  // The selected cards as [duo, duo, starfish?], or null if they aren't playable.
  function selectedDuo() {
    const cards = selected.map(id => game.players[0].hand.find(c => c.id === id));
    const stars = cards.filter(c => c.type === 'starfish');
    const rest = cards.filter(c => c.type !== 'starfish');
    if (rest.length !== 2 || stars.length > 1) return null;
    const kind = duoKind(rest[0], rest[1]);
    return kind ? { kind, star: stars.length > 0, ids: rest.concat(stars).map(c => c.id) } : null;
  }

  // What you can take a card from right now, in words.
  function takePrompt() {
    const click = touch ? 'tap' : 'click', Click = touch ? 'Tap' : 'Click';
    const how = touch ? '' : ': click it or drag it to your hand';
    const open = [0, 1].filter(i => game.canTakeDiscard(i));
    const draw = game.deck.length > 1 ? 'draw 2' : 'draw the last card';
    if (!game.deck.length) {
      if (!open.length) return 'The deck and both piles are empty, so there is no card to take.';
      return open.length === 2 ? `The deck is empty. Take the top card of a pile${how}.`
        : `The deck and pile ${2 - open[0]} are empty. You can only take from pile ${open[0] + 1}${how}.`;
    }
    if (game.current.blocked) return 'A jellyfish blocks you: draw 1 card from the deck.';
    if (!open.length) return `Both piles are empty, so you can only use the deck: ${click} it to ${draw}.`;
    if (open.length === 1) return `Pile ${2 - open[0]} is empty. ${Click} the deck to ${draw}, or take from pile ${open[0] + 1}${how}.`;
    return `${Click} the deck to ${draw}, or ${touch ? 'tap a pile to take its card' : `take from a pile${how}`}.`;
  }

  // While you hold a pile's card: what else you could still take instead.
  function otherSources() {
    const other = [game.canTakeDiscard(1 - holding) && `pile ${2 - holding}`, game.deck.length > 0 && 'the deck'].filter(Boolean);
    return other.length ? ` You can still pick ${other.join(' or ')}.` : '';
  }

  function renderPrompt() {
    const box = $('prompt');
    const say = (text, ...rest) => box.replaceChildren(el('span', {}, text), ...rest.filter(Boolean));
    if (['roundEnd', 'gameOver'].includes(game.phase)) {
      return say('Round over.', button('Show results', () => { modalHidden = false; render(); }, 'primary'));
    }
    const last = game.lastChance ? `LAST CHANCE called by ${game.players[game.lastChance.caller].name}. ` : '';
    if (!myTurn()) return say(`${last}${game.current.name} is playing…`);
    if (notice) notice = String(notice);

    const confirm = (card, text, run) => {
      const label = choicesLeft(card) ? 'Confirm' : 'Confirm and end turn';
      say(text, button(label, run, 'primary'));
      markEnter(box);
      countDown(label, () => { run(); endIfPlaying(); });
    };
    if (game.phase === 'take' && holding != null) {
      return confirm(heldCard(), `Keep the ${TYPES[heldCard().type].name}?${otherSources()}`,
        () => { const i = holding; holding = null; actAndEnd(() => game.takeDiscard(i)); });
    }
    if (game.phase === 'take') {
      return say(last + takePrompt(),
        game.canSkipTake() && button('Continue', () => actAndEnd(() => game.skipTake())));
    }
    if (game.phase === 'keep') {
      const click = touch ? 'tap' : 'click', Click = touch ? 'Tap' : 'Click';
      if (game.drawn.length < 2) return say(`Last card of the deck: ${click} it or drag it to your hand.`);
      const chosen = game.drawn.find(c => c.id === keepChoice);
      if (chosen && parked) {
        return confirm(chosen, `Keep the ${TYPES[chosen.type].name}, discard the ${TYPES[otherThan(chosen.id).type].name}? You can still swap them.`,
          () => finishKeep(keepChoice, parked.pile));
      }
      if (parked) return say(`Now ${click} the ${TYPES[otherThan(parked.id).type].name} to keep it, or drag it to your hand.`);
      // An empty pile must be filled first, so sometimes only one is allowed.
      const targets = game.discardTargets();
      const where = targets.length === 1 ? `pile ${targets[0] + 1}` : 'a pile';
      return say(chosen
        ? `Now ${click} ${where} to discard the ${TYPES[otherThan(chosen.id).type].name}, or drag it there.`
        : `${Click} the card you want to keep, or drag it to your hand. The other goes to ${where}.`);
    }
    if (game.phase === 'crab' && game.opened == null) {
      return say(`Crabs: ${touch ? 'tap' : 'click'} the pile you want to look through. You can open only one.`);
    }
    if (game.phase !== 'play') return say('Choose a card…');

    const me = game.players[0];
    const duo = !me.blocked && selectedDuo();
    const hint = me.blocked ? 'You cannot play duos this turn.'
      : availableDuos(me.hand).length ? 'Select a duo to play. Adding a Starfish cancels its effect.' : '';
    const controls = [];
    if (duo && duo.kind === 'shark' && !duo.star && game.sharkTargets().length) {
      return say(`Steal a random card from whom? ${touch ? 'Tap' : 'Click'} a selected card to cancel.`,
        ...game.sharkTargets().map(i => button(game.players[i].name, () => play(duo.ids, i), 'primary', i)));
    }
    if (duo) {
      controls.push(button(duo.star ? 'Play trio (no effect)' : 'Play duo', () => play(duo.ids), 'primary'));
    }
    if (game.canEndRound()) {
      controls.push(button('STOP', () => act(() => game.endTurn('stop')), null, 's'),
        button('LAST CHANCE', () => act(() => game.endTurn('last')), null, 'l'));
    }
    controls.push(button('End turn', () => act(() => game.endTurn()), 'primary'));
    say(notice || last + hint, ...controls);
    markEnter(box);
    countDown('End turn', endIfPlaying);
  }

  function play(ids, target) {
    // Fish and sharks bring a card you have not seen, so those wait for you.
    const surprise = ids.length === 2 && ['fish', 'shark'].includes(selectedDuo()?.kind);
    (surprise ? act : actAndEnd)(() => {
      const r = game.playDuo(ids, target);
      if (r.card) notice = `You stole: ${TYPES[r.card.type].name}.`;
    });
  }

  let modalHidden = false;
  let keepChoice = null;
  let parked = null;      // a drawn card already placed on a pile: { id, pile }
  let holding = null;       // the pile whose top card you have picked up but not confirmed

  function show(...content) {
    stopIdle();
    modal.className = '';
    // Flatten lists and drop empty slots, or they are printed as text.
    modal.replaceChildren(...content.flat().filter(Boolean));
    if (!modal.open) modal.showModal();
    modal.focus();      // no button is focused, so Enter means the main action
    markEnter(modal);
  }
  // Emptied on closing, so its hidden buttons cannot answer to keys.
  const hide = () => { if (modal.open) modal.close(); modal.replaceChildren(); };

  // Full cards to pick one from.
  function choose(title, cards, take) {
    const me = game.players[0], hand = me.hand, held = SSP.countTypes(game.cardsOf(me));
    show(
      el('h2', {}, title),
      el('div', { class: 'choices' }, cards.map(c => cardEl(c, { onclick: () => actAndEnd(() => take(c)) }))),
      hand.length ? el('div', { class: 'label own' }, 'Your hand') : null,
      el('div', { class: 'row own' }, hand.map(c => cardEl(c, { held: held[c.type] }))));
  }

  function renderModal() {
    if (!['roundEnd', 'gameOver'].includes(game.phase)) modalHidden = false;
    if (game.phase === 'gameOver' || game.phase === 'roundEnd') return modalHidden ? hide() : showResults();
    if (!myTurn()) return hide();
    if (game.phase === 'crab' && game.opened != null) {
      const i = game.opened;
      return choose(`Crabs: take one card from pile ${i + 1}`, game.piles[i].slice().reverse(), c => game.crabTake(i, c.id));
    }
    if (game.phase === 'lobster') return choose('Lobster: take one card', game.drawn, c => game.lobsterTake(c.id));
    hide();
  }

  function showResults() {
    const r = game.result;
    const over = game.phase === 'gameOver';
    const name = i => game.players[i].name;
    let title = over ? `${name(r.winner)} ${r.winner === 0 ? 'win' : 'wins'} the game!` : 'Round over';
    let sub = '';
    if (r.type === 'mermaids') sub = 'All 4 mermaids: instant win.';
    if (r.type === 'empty') sub = 'The deck ran out, so nobody scores.';
    if (r.type === 'stop') sub = `${name(r.ender)} said STOP.`;
    if (r.type === 'last') sub = `${name(r.ender)} said LAST CHANCE and ${r.callerWon ? 'won the bet' : 'lost the bet'}.`;

    const table = r.rows && el('table', {},
      el('tr', {}, ['Player', 'Card points', 'Colour bonus', 'This round', 'Total'].map(h => el('th', {}, h))),
      r.rows.map((row, i) => el('tr', {},
        el('td', {}, name(i)),
        el('td', {}, `${row.points}`, el('div', { class: 'label' }, row.parts.map(p => `${p.label} ${p.pts}`).join(', '))),
        el('td', {}, String(row.bonus)),
        el('td', {}, `+${row.gained}`),
        el('td', {}, String(game.players[i].total)))));

    show(el('h2', {}, title), el('p', {}, sub), table || '', el('div', { class: 'actions' },
      button('View table', () => { modalHidden = true; render(); }),
      over ? button('New game', newGameDialog, 'primary')
        : button('Next round', () => act(() => game.nextRound()), 'primary')));
  }

  function newGameDialog() {
    clearTimeout(timer);
    show(
      game ? el('h2', {}, 'New game') : el('h2', { class: 'logo' }, document.querySelector('h1.logo svg').cloneNode(true), 'Sea Salt & Paper'),
      el('p', {}, 'How many players, including you?'),
      el('div', { class: 'actions' }, [2, 3, 4].map(n => button(`${n} players`, () => start(n - 1), 'primary', n))),
      el('div', { class: 'actions' }, button('How to play', showRules, null, 'r'),
        game ? button('Cancel', () => { hide(); render(); }) : null));
  }

  function start(n) {
    hide();
    game = new Game(['You', 'Skipper', 'Pearl', 'Sandy'].slice(0, n + 1));
    selected = []; keepChoice = null; parked = null; holding = null; notice = '';
    render();
  }

  const sym = type => {
    const node = el('span', { class: 'sym', title: TYPES[type].name });
    node.innerHTML = SSPCard.symbol(type);
    return node;
  };
  const tile = (symbols, title, text, badge) => el('div', { class: 'tile' },
    el('div', { class: 'syms' }, symbols), el('b', {}, title), el('p', {}, text),
    badge && el('em', {}, badge));
  const section = (title, cls, ...kids) => [el('h3', {}, title), el('div', { class: cls }, kids)];
  const duo = (a, b, title, text) => tile([sym(a), el('i', {}, '+'), sym(b)], title, text, '1 pt');
  const ladder = (type, steps) => tile([sym(type)], `${TYPES[type].name} ×${TYPES[type].count}`,
    el('span', { class: 'ladder' }, steps.map((n, i) => el('span', { title: `${i + 1} cards` }, `${n}`))));
  const per = (type, counted, points) => tile([sym(type), el('i', {}, '→'), sym(counted)],
    TYPES[type].name, `${points} for each ${TYPES[counted].name}`);

  // Worked examples from the rules sheet, shown with the game's own cards.
  const faces = cards => el('div', { class: 'faces' }, cards.map(([type, colour]) => {
    const node = el('span', { title: TYPES[type].name });
    node.innerHTML = SSPCard.face({ type, colour });
    return node;
  }));
  const group = (points, ...cards) => el('figure', {}, faces(cards), el('figcaption', {}, points));
  const example = (title, ...kids) => el('div', { class: 'example' }, el('b', {}, title), kids);
  const player = (title, ...groups) => el('div', { class: 'player' }, el('b', {}, title), el('div', { class: 'groups' }, groups));

  function showRules() {
    clearTimeout(timer);
    const step = (n, title, text) => el('div', { class: 'tile step' }, el('em', {}, n), el('b', {}, title), el('p', {}, text));
    const colours = el('div', { class: 'chips' }, Object.entries(SSP.COLOURS).map(([c, n]) => {
      const chip = el('span', { class: `swatch c-${c}` });
      chip.innerHTML = SSPCard.sign(c);
      return el('span', { class: 'colour' }, chip, `${colourName(c)} ×${n}`);
    }));
    const keys = [['D', 'Draw from the deck'], ['1  2', 'Take from a pile, or discard on it'], ['← →', 'Pick which drawn card to keep'],
      ['Enter', 'Confirm your card, play the duo, end the turn, next round'], ['S', 'STOP'], ['L', 'LAST CHANCE'], ['1 2 3', 'Choose whom to steal from']];
    show(
      el('h2', {}, 'How to play'),
      el('p', { class: 'lead' }, 'Collect points over several rounds. First to 40, 35 or 30 points wins (2, 3 or 4 players).'),
      section('Your turn', 'grid three',
        step('1', 'Take a card', 'Draw two and keep one, or take the top card of a discard pile.'),
        step('2', 'Play duos', 'Optional. Lay down a matching pair to use its effect.'),
        step('3', 'End the round?', 'With 7 points or more you may call STOP or LAST CHANCE.')),
      section('Duo cards', 'grid',
        duo('crab', 'crab', 'Crabs', 'Choose one discard pile, look through it and take any card.'),
        duo('boat', 'boat', 'Boats', 'Take another turn.'),
        duo('fish', 'fish', 'Fish', 'Take the top card of the deck.'),
        duo('swimmer', 'shark', 'Swimmer and shark', 'Steal a random card from a player.'),
        duo('swimmer', 'jellyfish', 'Swimmer and jellyfish', 'On their next turn the others draw just 1 card from the deck, and can’t play duos or end the round.'),
        duo('lobster', 'crab', 'Lobster and crab', 'Look at 5 cards from the deck and keep one.'),
        tile([sym('starfish')], 'Starfish', 'Add it to a duo to make a trio worth 3 pts. The duo’s effect is cancelled.', '+2 pts')),
      section('Collector cards', 'grid',
        ladder('shell', [0, 2, 4, 6, 8, 10]), ladder('octopus', [0, 3, 6, 9, 12]),
        ladder('penguin', [1, 3, 5]), ladder('sailor', [0, 5]),
        tile([sym('seahorse')], 'Seahorse', 'Counts as one more card in a collection you have started.')),
      section('Point multiplier cards', 'grid',
        per('lighthouse', 'boat', '1 pt'), per('shoal', 'fish', '1 pt'), per('colony', 'penguin', '2 pts'),
        per('captain', 'sailor', '3 pts'), per('cast', 'crab', '1 pt')),
      example('Example: penguins and their colony = 11 pts',
        el('div', { class: 'groups' },
          group('3 penguins: 5 pts', ['penguin', 'purple'], ['penguin', 'lightorange'], ['penguin', 'lightpink']),
          group('Colony: 2 × 3 = +6 pts', ['colony', 'lightgreen']))),
      section('Mermaid cards and colours', 'grid two',
        tile([sym('mermaid')], 'Mermaid', 'Each one scores your next biggest colour group, one point per card.', 'All 4 win'),
        tile([sym('boat'), sym('fish'), sym('crab')], 'Colour bonus', 'In a LAST CHANCE round: one point per card of your most common colour.')),
      example('Example: two mermaids = 7 pts',
        el('div', { class: 'groups' },
          group('Light blue, most cards: 4 pts', ['shell', 'lightblue'], ['fish', 'lightblue'], ['boat', 'lightblue'], ['crab', 'lightblue']),
          group('Light green, second: 3 pts', ['crab', 'lightgreen'], ['shell', 'lightgreen'], ['fish', 'lightgreen']),
          group('The mermaids', ['mermaid', 'white'], ['mermaid', 'white']))),
      colours,
      section('Ending the round', 'grid two',
        tile([el('span', { class: 'call' }, 'STOP')], 'Play it safe', 'The round ends now. Everyone scores their card points.'),
        tile([el('span', { class: 'call' }, 'LAST CHANCE')], 'Make a bet', 'The others get one more turn. Still highest or tied? You score cards + colour bonus, they score only their bonus. Otherwise you score only your bonus and they score their cards.')),
      example('Example round',
        player('Player 1 = 7 pts',
          group('Boat duo: 1 pt', ['boat', 'darkblue'], ['boat', 'yellow']),
          group('3 octopus: 6 pts', ['octopus', 'lightgrey'], ['octopus', 'yellow'], ['octopus', 'lightblue'])),
        player('Player 2 = 4 pts',
          group('Fish duo: 1 pt', ['fish', 'lightgreen'], ['fish', 'yellow']),
          group('2 shells: 2 pts', ['shell', 'lightblue'], ['shell', 'lightgrey']),
          group('Boat duo: 1 pt', ['boat', 'darkblue'], ['boat', 'lightblue'])),
        el('p', {}, 'If player 1 says STOP, both score their card points: 7 and 4.'),
        el('p', {}, 'If player 1 says LAST CHANCE (and still leads after player 2’s last turn): player 1 scores 7 + 2 for the colour bonus (yellow) = 9 pts. Player 2 scores only their colour bonus (light blue) = 2 pts.')),
      keyboard && section('Keyboard', 'keys', keys.map(([k, what]) => el('div', {}, el('kbd', {}, k), el('span', {}, what)))),
      el('p', { class: 'signature' }, '2026 · Alina Artemiuk'),
      el('div', { class: 'actions sticky' }, button('Close', () => { hide(); if (game) render(); else newGameDialog(); }, 'primary')));
    modal.className = 'rules';
    modal.scrollTop = 0;
  }

  // Enter triggers the main button, unless there is a choice between several (those have number keys).
  function markEnter(scope) {
    const main = [...scope.querySelectorAll('button.primary')];
    if (main.length && main.filter(b => b.dataset.hot).length < 2) main[0].setAttribute('data-enter', '');
  }

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!keyboard) {
      keyboard = true;
      document.body.classList.add('keyboard');
    }
    // A button reached with Tab keeps its usual Enter behaviour.
    if (e.key === 'Enter' && e.target.matches('button:focus-visible')) return;
    const scope = modal.open ? modal : document;
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !modal.open && game && keeping() && game.drawn.length === 2) {
      e.preventDefault();
      return takeDrawn(game.drawn[e.key === 'ArrowLeft' ? 0 : 1].id);
    }
    const enter = e.key === 'Enter';
    const target = scope.querySelector(enter ? '[data-enter]' : `[data-hot="${CSS.escape(e.key.toLowerCase())}"]`);
    if (enter || target) e.preventDefault();
    if (target && !e.repeat) target.click();
  });

  // Light or dark, remembered between visits.
  const fold = SSPToggle($('themeBtn'));
  function setTheme(light, instant) {
    fold(!light, instant);
    document.body.classList.toggle('light', light);
    const btn = $('themeBtn');
    btn.title = light ? 'Switch to dark theme' : 'Switch to light theme';
    btn.setAttribute('aria-label', btn.title);
    document.querySelector('meta[name="theme-color"]').content = light ? '#cfdde7' : '#111113';
    try { localStorage.setItem('ssp-theme', light ? 'light' : 'dark'); } catch (e) { /* storage blocked */ }
  }
  let savedTheme = null;
  try { savedTheme = localStorage.getItem('ssp-theme'); } catch (e) { /* storage blocked */ }
  setTheme(savedTheme === 'light', true);
  $('themeBtn').onclick = () => setTheme(!document.body.classList.contains('light'));
  $('newBtn').onclick = newGameDialog;
  $('rulesBtn').onclick = showRules;
  $('tabCards').onclick = () => togglePanel('guideBox');
  $('tabLog').onclick = () => togglePanel('logBox');
  // A tap on the dimmed table closes the panel.
  $('drawer').onclick = e => { if (e.target === $('drawer')) togglePanel(open.guideBox ? 'guideBox' : 'logBox'); };
  // On phones Log, Rules and New game sit in a menu; tapping anywhere else closes it.
  const openMenu = open => {
    $('menu').classList.toggle('open', open);
    $('menuBtn').setAttribute('aria-expanded', open);
  };
  $('menuBtn').onclick = () => openMenu(!$('menu').classList.contains('open'));
  document.addEventListener('click', e => { if (!e.target.closest('#menuBtn')) openMenu(false); });
  window.addEventListener('resize', fit);
  if (document.fonts) document.fonts.ready.then(() => game && fit());
  showPanels();
  renderGuide();
  modal.tabIndex = -1;
  modal.addEventListener('cancel', e => e.preventDefault());
  newGameDialog();
})();
