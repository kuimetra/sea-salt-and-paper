"""What the network sees: a position as a list of numbers, using only what the player may know.

`features` in ai.js does the same; check.py makes sure they agree.
"""
import numpy as np

from compiled import njit
from rules import (CALLER, COLOUR, DECK_SIZE, EXTRA_TURNS, HAND, MAX_PLAYERS, N_CARDS, N_COLOURS, N_TYPES, PILE,
                   PLAYED, PLAYERS, TARGET, TURNS_LEFT, TYPE, score, top)

# What happens right after the move under consideration.
EVENTS = ['draw', 'play', 'crab', 'lobster', 'fish', 'steal1', 'steal2', 'steal3', 'end', 'stop', 'last']
(DRAWING, PLAYING, SEARCHING, REVEALING, FISHING, STEALING, _, _,      # STEALING + 0, 1 or 2: from whom
 ENDING, STOPPING, BETTING) = range(len(EVENTS))
N_EVENTS = len(EVENTS)

N_DUO = 7           # crab .. lobster: the types that make duos
N_OWN = N_TYPES + N_DUO + N_COLOURS + 8
N_PILE = 3 + 2 * N_TYPES
N_UNSEEN = N_TYPES + N_COLOURS + 6
N_OPPONENT = 8 + N_DUO + N_TYPES
N_FEATURES = N_OWN + 2 * N_PILE + N_UNSEEN + (MAX_PLAYERS - 1) * N_OPPONENT + N_EVENTS + 4

N_TOTALS_FEATURES = 3 + 2 * MAX_PLAYERS


@njit
def flag(condition):
    return 1.0 if condition else 0.0


@njit
def write(x, at, values, scale):
    """Put scaled values into x from position `at`; returns the next free position."""
    for value in values:
        x[at] = value / scale
        at += 1
    return at


@njit
def features(game, me, event, x):
    """Describe the position for player `me`, just before `event`."""
    info, n = game.info, game.info[PLAYERS]
    target = TARGET[n]

    # Count the cards by where they are, as far as `me` can tell.
    hand, played = np.zeros(N_TYPES), np.zeros((MAX_PLAYERS, N_TYPES))
    known, held = np.zeros((MAX_PLAYERS, N_TYPES)), np.zeros(MAX_PLAYERS)
    colours = np.zeros((MAX_PLAYERS, N_COLOURS), np.int64)
    in_pile = np.zeros((2, N_TYPES))
    unseen, unseen_colours = np.zeros(N_TYPES), np.zeros(N_COLOURS)
    for card in range(N_CARDS):
        place, kind, colour = game.where[card], TYPE[card], COLOUR[card]
        if PILE <= place < PILE + 2:
            in_pile[place - PILE, kind] += 1
        elif PLAYED <= place < PILE:
            played[place - PLAYED, kind] += 1
            colours[place - PLAYED, colour] += 1
        elif place == HAND + me:
            hand[kind] += 1
            colours[me, colour] += 1
        else:
            holder = place - HAND if HAND <= place < PLAYED else -1
            if holder >= 0:
                held[holder] += 1
            if holder >= 0 and game.known[card]:
                known[holder, kind] += 1
                colours[holder, colour] += 1
            else:
                unseen[kind] += 1
                unseen_colours[colour] += 1

    x[:] = 0

    # My own cards.
    own = (hand + played[me]).astype(np.int64)
    points = score(own, colours[me])
    at = write(x, 0, own, 3)
    at = write(x, at, hand[:N_DUO], 3)
    at = write(x, at, colours[me], 4)
    at = write(x, at, (points / 10, flag(points >= 7), colours[me].max() / 5, game.total[me] / target,
                       (game.total[me] + points) / target, flag(game.total[me] + points >= target),
                       flag(game.blocked[me]), 1.0 * info[EXTRA_TURNS]), 1)

    # The discard piles, and what their top cards would do for me.
    for pile in range(2):
        gain = same_colour = 0
        if game.size[pile]:
            card = top(game, pile)
            own[TYPE[card]] += 1
            colours[me, COLOUR[card]] += 1
            gain, same_colour = score(own, colours[me]) - points, colours[me, COLOUR[card]]
            own[TYPE[card]] -= 1
            colours[me, COLOUR[card]] -= 1
        at = write(x, at, (game.size[pile] / 10, gain / 5, same_colour / 4), 1)
        at = write(x, at, in_pile[pile], 2)
        if game.size[pile]:
            x[at + TYPE[card]] = 1
        at += N_TYPES

    # The unseen cards and the state of the round.
    at = write(x, at, unseen, 3)
    at = write(x, at, unseen_colours, 5)
    at = write(x, at, (info[DECK_SIZE] / 60, flag(info[DECK_SIZE] == 0), flag(info[DECK_SIZE] <= 2 * n),
                       flag(info[CALLER] >= 0), flag(info[CALLER] == me), info[TURNS_LEFT] / 3), 1)

    # The opponents, in the order in which they play after me.
    best_opponent = 0
    for ahead in range(1, n):
        p = (me + ahead) % n
        seen = score((played[p] + known[p]).astype(np.int64), colours[p])
        best_opponent = max(best_opponent, seen)
        at = write(x, at, (1.0, held[p] / 10, seen / 10, colours[p].max() / 5, flag(game.blocked[p]),
                           game.total[p] / target, flag(info[CALLER] == p),
                           flag(game.total[p] + seen >= target)), 1)
        at = write(x, at, played[p, :N_DUO], 2)
        at = write(x, at, known[p], 2)
    at += (MAX_PLAYERS - n) * N_OPPONENT

    x[at + event] = 1
    at += N_EVENTS
    x[at + n - 2] = 1
    x[at + 3] = (points - best_opponent) / 10


@njit
def totals_features(game, me, starter, x):
    """Describe the game between two rounds, for player `me`."""
    n = game.info[PLAYERS]
    x[:] = 0
    x[n - 2] = 1
    for ahead in range(n):
        x[3 + ahead] = game.total[(me + ahead) % n] / TARGET[n]
    x[3 + MAX_PLAYERS + (starter - me) % n] = 1
