"""Playing whole games with the network, for learning (`self_play`) and for measuring (`match`)."""
from typing import NamedTuple

import numpy as np
from numba import prange

from compiled import njit
from features import N_FEATURES, N_TOTALS_FEATURES, totals_features
from moves import do_move, list_moves, new_options
from rules import (CALLER, LAST_CHANCE, MAX_PLAYERS, NOT_OVER, PHASE, PLAY, TURN, new_game, score_round,
                   start_round)

MAX_DECISIONS = 400         # of one player in one round
GAME_ROOM = 9000            # free rows a worker needs before it starts another game
TOTALS_SHARE = 4            # one row between rounds for every four decisions is plenty


class Log(NamedTuple):
    """Positions and learning targets collected by one worker."""
    x: np.ndarray           # position chosen at each decision
    y: np.ndarray           # its target: the chance of winning, as it looked afterwards
    totals_x: np.ndarray    # totals between rounds
    totals_y: np.ndarray    # 1 if that player won the game
    size: np.ndarray        # [rows used in x, rows used in totals_x]


class Trace(NamedTuple):
    """The decisions of each player in the current round."""
    row: np.ndarray         # where the position is in the log
    best: np.ndarray        # value of the best move
    explored: np.ndarray    # was another move played, to explore?
    steps: np.ndarray       # number of decisions


@njit(fastmath=True)
def value(net, x):
    """Chance of winning the game. Zero inputs are skipped, which makes this fast."""
    w1, b1, w2, b2, w3, b3 = net
    h1 = b1.copy()
    for i in range(len(x)):
        if x[i] != 0:
            for j in range(len(h1)):
                h1[j] += x[i] * w1[i, j]
    h2 = b2.copy()
    for i in range(len(h1)):
        if h1[i] > 0:
            for j in range(len(h2)):
                h2[j] += h1[i] * w2[i, j]
    out = b3[0]
    for i in range(len(h2)):
        if h2[i] > 0:
            out += h2[i] * w3[i, 0]
    return 1 / (1 + np.exp(-out))


@njit
def choose(net, options, explore):
    """Pick the best move, or sometimes a random one. Returns (move, value of the best, explored)."""
    count = options.count[0]
    best, pick = -1.0, 0
    for i in range(count):
        v = value(net, options.x[i])
        if v > best:
            best, pick = v, i
    if count > 1 and np.random.random() < explore:
        return np.random.randint(count), best, True
    return pick, best, False


@njit
def play_round(game, nets, seats, starter, explore, log, trace):
    """Returns how the round ended and who ended it."""
    start_round(game, starter)
    options = new_options()
    trace.steps[:] = 0
    ending = NOT_OVER
    while ending == NOT_OVER:
        me = game.info[TURN]
        list_moves(game, options)
        if options.count[0] == 0:       # deck and piles are empty: there is no card to take
            game.info[PHASE] = PLAY
            continue
        pick, best, explored = choose(nets[seats[me]], options, explore)
        if len(log.x):
            row, step = log.size[0], trace.steps[me]
            log.x[row] = options.x[pick]
            trace.row[me, step], trace.best[me, step], trace.explored[me, step] = row, best, explored
            log.size[0] += 1
            trace.steps[me] += 1
        ending = do_move(game, options.moves[pick])
    return ending, game.info[CALLER] if ending == LAST_CHANCE else me


@njit
def set_targets(log, trace, player, result, lam):
    """TD(lambda), backwards through a player's decisions: learn from what happened next."""
    for step in range(trace.steps[player] - 1, -1, -1):
        log.y[trace.row[player, step]] = result
        best = trace.best[player, step]
        # A random move says nothing about the moves before it.
        result = best if trace.explored[player, step] else lam * result + (1 - lam) * best


@njit
def play_game(nets, seats, totals_net, players, explore, lam, log, endings):
    """Play a game in which player p uses nets[seats[p]]. Returns the winner.

    Fills the log, unless it has no room at all, and counts how rounds end.
    """
    game = new_game(players)
    starter = np.random.randint(players)
    trace = Trace(np.zeros((MAX_PLAYERS, MAX_DECISIONS), np.int64), np.zeros((MAX_PLAYERS, MAX_DECISIONS)),
                  np.zeros((MAX_PLAYERS, MAX_DECISIONS), np.bool_), np.zeros(MAX_PLAYERS, np.int64))
    learning = len(log.x) > 0
    first_totals = log.size[1]
    winner = -1
    while winner < 0:
        ending, ender = play_round(game, nets, seats, starter, explore, log, trace)
        endings[ending] += 1
        winner = score_round(game, ending, ender)
        starter = (ender + 1) % players
        if not learning:
            continue
        for p in range(players):
            if winner >= 0:
                result = 1.0 if winner == p else 0.0
            else:
                row = log.size[1]
                totals_features(game, p, starter, log.totals_x[row])
                log.totals_y[row] = p       # replaced below, once the winner is known
                log.size[1] += 1
                result = value(totals_net, log.totals_x[row])
            set_targets(log, trace, p, result, lam)
    for row in range(first_totals, log.size[1]):
        log.totals_y[row] = log.totals_y[row] == winner
    return winner


@njit
def new_log(rows):
    return Log(np.zeros((rows, N_FEATURES), np.float32), np.zeros(rows, np.float32),
               np.zeros((rows // TOTALS_SHARE, N_TOTALS_FEATURES), np.float32),
               np.zeros(rows // TOTALS_SHARE, np.float32), np.zeros(2, np.int64))


@njit(parallel=True)
def _self_play(net, totals_net, workers, rows, explore, lam, seed):
    x = np.zeros((workers, rows, N_FEATURES), np.float32)
    y = np.zeros((workers, rows), np.float32)
    totals_x = np.zeros((workers, rows // TOTALS_SHARE, N_TOTALS_FEATURES), np.float32)
    totals_y = np.zeros((workers, rows // TOTALS_SHARE), np.float32)
    sizes, endings = np.zeros((workers, 2), np.int64), np.zeros((workers, 4), np.int64)
    for w in prange(workers):
        np.random.seed(seed + w)
        log = Log(x[w], y[w], totals_x[w], totals_y[w], sizes[w])
        seats = np.zeros(MAX_PLAYERS, np.int64)
        while log.size[0] < rows - GAME_ROOM and log.size[1] < rows // TOTALS_SHARE - MAX_DECISIONS:
            players = (2, 2, 3, 4)[np.random.randint(4)]
            play_game((net, net), seats, totals_net, players, explore, lam, log, endings[w])
    return x, y, totals_x, totals_y, sizes, endings


def self_play(net, totals_net, workers, explore, lam, seed, rows=24_000):
    """Let the network play itself on several threads.

    Returns the decisions (x, y), the totals between rounds (x, y), and how many rounds ended by
    STOP, LAST CHANCE, an empty deck and mermaids.
    """
    x, y, totals_x, totals_y, sizes, endings = _self_play(net, totals_net, workers, rows, explore, lam, seed)

    def used(buffers, sizes):
        return np.concatenate([b[:size] for b, size in zip(buffers, sizes)])

    decisions = used(x, sizes[:, 0]), used(y, sizes[:, 0])
    totals = used(totals_x, sizes[:, 1]), used(totals_y, sizes[:, 1])
    return decisions, totals, endings.sum(0)


@njit(parallel=True)
def match(net, rival, totals_net, players, games, seed, workers):
    """Share of games won by one player using `net` against players using `rival`."""
    wins = np.zeros(workers)
    for w in prange(workers):
        np.random.seed(seed + w)
        log, endings = new_log(0), np.zeros(4, np.int64)
        for g in range(games // workers):
            seats = np.ones(MAX_PLAYERS, np.int64)
            seats[g % players] = 0
            wins[w] += play_game((net, rival), seats, totals_net, players, 0.0, 0.0, log, endings) == g % players
    return wins.sum() / (games // workers * workers)
