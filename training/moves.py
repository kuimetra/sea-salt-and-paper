"""The moves of the game: listing them, with the position each one leads to, and carrying them out."""
from typing import NamedTuple

import numpy as np

from compiled import njit
from features import (BETTING, DRAWING, ENDING, FISHING, N_FEATURES, PLAYING, REVEALING, SEARCHING, STEALING, STOPPING,
                      features)
from rules import (BOAT, CALLER, CRAB, DECK, DECK_SIZE, DRAWN, DRAWN_SIZE, EMPTY_DECK, EXTRA_TURNS, FISH, HAND,
                   JELLYFISH, KEEP, LAST_CHANCE, LOBSTER, MERMAID, MERMAIDS, N_CARDS, NOT_OVER, PHASE, PILE, PLAY,
                   PLAYED, PLAYERS, REVEAL, SEARCH, SHARK, STOP, SWIMMER, TAKE, TURN, TURNS_LEFT, TYPE, count_cards,
                   discard, draw, draw_choice, find, has_hand, score, take_from_pile, top)

# Kinds of move, and what the rest of the row means.
(DRAW,              # -
 TAKE_DISCARD,      # card, -, pile
 KEEP_CARD,         # card, other card or -1, pile for the other card
 PICK_FROM_PILE,    # card, -, pile
 PICK_FROM_DECK,    # card
 PLAY_DUO,          # card, card, player to steal from or -1
 END_TURN, SAY_STOP, SAY_LAST_CHANCE) = range(9)

DUOS = np.array([[CRAB, CRAB], [BOAT, BOAT], [FISH, FISH], [SWIMMER, SHARK], [SWIMMER, JELLYFISH], [CRAB, LOBSTER]])
MAX_MOVES = 70


class Options(NamedTuple):
    moves: np.ndarray       # one move per row: kind, card, other card, pile or player
    x: np.ndarray           # the position after each move, as features
    count: np.ndarray       # [number of moves]


@njit
def new_options():
    return Options(np.zeros((MAX_MOVES, 4), np.int64), np.zeros((MAX_MOVES, N_FEATURES), np.float32),
                   np.zeros(1, np.int64))


@njit
def offer(options, game, event, kind, card=-1, other=-1, target=-1):
    """Add a move. The game must be in the position that the move leads to."""
    i = options.count[0]
    options.moves[i] = kind, card, other, target
    features(game, game.info[TURN], event, options.x[i])
    options.count[0] += 1


# ---------- listing: try each move, describe the result, undo it ----------

@njit
def list_moves(game, options):
    options.count[0] = 0
    phase = game.info[PHASE]
    if phase == TAKE:
        list_takes(game, options)
    elif phase == KEEP:
        list_keeps(game, options)
    elif phase == SEARCH:
        list_pile_cards(game, options)
    elif phase == REVEAL:
        list_revealed(game, options)
    else:
        list_endings(game, options)
        list_duos(game, options)


@njit
def list_takes(game, options):
    me = game.info[TURN]
    if game.info[DECK_SIZE]:
        offer(options, game, DRAWING, DRAW)
    if game.blocked[me] and game.info[DECK_SIZE]:
        return
    for pile in range(2):
        if game.size[pile]:
            card = top(game, pile)
            game.size[pile] -= 1
            game.where[card] = HAND + me
            offer(options, game, PLAYING, TAKE_DISCARD, card, -1, pile)
            discard(game, pile, card)


@njit
def list_keeps(game, options):
    hand = HAND + game.info[TURN]
    if game.info[DRAWN_SIZE] == 1:
        card = game.drawn[0]
        game.where[card] = hand
        offer(options, game, PLAYING, KEEP_CARD, card)
        game.where[card] = DRAWN
        return
    must_fill = (game.size == 0).any()      # an empty pile has to be filled first
    for i in range(2):
        card, other = game.drawn[i], game.drawn[1 - i]
        game.where[card] = hand
        for pile in range(2):
            if must_fill and game.size[pile]:
                continue
            discard(game, pile, other)
            offer(options, game, PLAYING, KEEP_CARD, card, other, pile)
            game.size[pile] -= 1
        game.where[card] = game.where[other] = DRAWN


@njit
def list_pile_cards(game, options):
    hand = HAND + game.info[TURN]
    for pile in range(2):
        before = game.piles[pile, :game.size[pile]].copy()
        for card in before:
            take_from_pile(game, pile, card)
            game.where[card] = hand
            offer(options, game, PLAYING, PICK_FROM_PILE, card, -1, pile)
            game.where[card] = PILE + pile
            game.size[pile] = len(before)
            game.piles[pile, :len(before)] = before


@njit
def list_revealed(game, options):
    cards = game.drawn[:game.info[DRAWN_SIZE]]
    game.where[cards] = DECK                    # all but one go back into the deck
    game.info[DECK_SIZE] += len(cards) - 1
    for card in cards:
        game.where[card] = HAND + game.info[TURN]
        offer(options, game, PLAYING, PICK_FROM_DECK, card)
        game.where[card] = DECK
    game.where[cards] = DRAWN
    game.info[DECK_SIZE] -= len(cards) - 1


@njit
def list_endings(game, options):
    me = game.info[TURN]
    offer(options, game, ENDING, END_TURN)
    if not game.blocked[me] and game.info[CALLER] < 0 and score(*count_cards(game, me)) >= 7:
        offer(options, game, STOPPING, SAY_STOP)
        offer(options, game, BETTING, SAY_LAST_CHANCE)


@njit
def list_duos(game, options):
    me, n = game.info[TURN], game.info[PLAYERS]
    if game.blocked[me]:
        return
    for i in range(len(DUOS)):
        card = find(game, HAND + me, DUOS[i, 0])
        other = find(game, HAND + me, DUOS[i, 1], card)
        if card < 0 or other < 0:
            continue
        extra, blocked = game.info[EXTRA_TURNS], game.blocked.copy()
        event = lay_duo(game, card, other)
        if event == STEALING:
            for ahead in range(1, n):
                victim = (me + ahead) % n
                if has_hand(game, victim):
                    offer(options, game, STEALING + ahead - 1, PLAY_DUO, card, other, victim)
        else:
            offer(options, game, event, PLAY_DUO, card, other)
        game.where[card] = game.where[other] = HAND + me
        game.info[EXTRA_TURNS] = extra
        game.blocked[:] = blocked


# ---------- carrying out ----------

@njit
def lay_duo(game, card, other):
    """Put a duo on the table. Returns what it sets off, or PLAYING if nothing more happens."""
    me = game.info[TURN]
    game.where[card] = game.where[other] = PLAYED + me
    first, second = TYPE[card], TYPE[other]
    if second == BOAT:
        game.info[EXTRA_TURNS] += 1
    elif second == JELLYFISH:
        for p in range(game.info[PLAYERS]):
            game.blocked[p] |= p != me
    elif second == SHARK:
        for p in range(game.info[PLAYERS]):
            if p != me and has_hand(game, p):
                return STEALING
    elif second == CRAB and game.size.any():
        return SEARCHING
    elif second == FISH and game.info[DECK_SIZE]:
        return FISHING
    elif second == LOBSTER and game.info[DECK_SIZE]:
        return REVEALING
    return PLAYING


@njit
def steal(game, victim):
    """A random card from the victim's hand."""
    stolen, seen = -1, 0
    for card in range(N_CARDS):
        if game.where[card] == HAND + victim:
            seen += 1
            if np.random.random() * seen < 1:
                stolen = card
    # Nobody else sees which card went, so what was known of that hand no longer holds,
    # unless it lies open after LAST CHANCE.
    if game.info[CALLER] != victim:
        game.known[game.where == HAND + victim] = False
    game.known[stolen] = False
    return stolen


@njit
def receive(game, card):
    """Take a card into hand; four mermaids end the game."""
    me = game.info[TURN]
    game.where[card] = HAND + me
    mermaids = 0
    for c in range(N_CARDS):
        if TYPE[c] == MERMAID and (game.where[c] == HAND + me or game.where[c] == PLAYED + me):
            mermaids += 1
    return MERMAIDS if mermaids == 4 else NOT_OVER


@njit
def do_move(game, move):
    """Carry out a move of the current player. Returns how the round ended, or NOT_OVER."""
    kind, card, other, target = move
    info, me = game.info, game.info[TURN]
    if kind == DRAW:
        if not game.blocked[me]:
            draw_choice(game, 2)
            info[PHASE] = KEEP
            return NOT_OVER
        card = draw(game)
    elif kind == TAKE_DISCARD:
        game.size[target] -= 1
        game.known[card] = True
    elif kind == KEEP_CARD:
        if other >= 0:
            discard(game, target, other)
    elif kind == PICK_FROM_PILE:
        take_from_pile(game, target, card)
    elif kind == PICK_FROM_DECK:
        return_to_deck(game, card)
    elif kind == PLAY_DUO:
        return play_duo(game, card, other, target)
    else:
        info[PHASE] = TAKE
        return finish_turn(game, kind)
    info[PHASE] = PLAY
    return receive(game, card)


@njit
def return_to_deck(game, picked):
    """Shuffle the revealed cards back, except the one that was picked."""
    for card in game.drawn[:game.info[DRAWN_SIZE]]:
        if card != picked:
            game.where[card] = DECK
            game.deck[game.info[DECK_SIZE]] = card
            game.info[DECK_SIZE] += 1
    size = game.info[DECK_SIZE]
    game.deck[:size] = np.random.permutation(game.deck[:size])


@njit
def play_duo(game, card, other, victim):
    event = lay_duo(game, card, other)
    if event == SEARCHING:
        game.info[PHASE] = SEARCH
    elif event == REVEALING:
        draw_choice(game, 5)
        game.info[PHASE] = REVEAL
    elif event == FISHING:
        return receive(game, draw(game))
    elif event == STEALING:
        return receive(game, steal(game, victim))
    return NOT_OVER


@njit
def finish_turn(game, kind):
    info, me = game.info, game.info[TURN]
    after_me = (me + 1) % info[PLAYERS]
    if kind == SAY_STOP:
        return STOP
    if kind == SAY_LAST_CHANCE:
        info[CALLER], info[TURNS_LEFT], info[EXTRA_TURNS] = me, info[PLAYERS] - 1, 0
        game.known[game.where == HAND + me] = True      # the caller's hand is shown
        info[TURN] = after_me
        return NOT_OVER

    game.blocked[me] = False
    if info[DECK_SIZE] == 0 and info[CALLER] < 0:
        return EMPTY_DECK
    if info[EXTRA_TURNS]:
        info[EXTRA_TURNS] -= 1
        return NOT_OVER
    info[TURN] = after_me
    if info[CALLER] >= 0:
        info[TURNS_LEFT] -= 1
        if info[TURNS_LEFT] == 0:
            return LAST_CHANCE
    return NOT_OVER
