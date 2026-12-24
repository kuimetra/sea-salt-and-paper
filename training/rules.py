"""The rules of engine.js: the deck, scoring, and the state of a game."""
from typing import NamedTuple

import numpy as np

from compiled import njit

# Same order, counts and colour spreading as engine.js, so card ids match.
TYPES = dict(crab=9, boat=8, fish=7, swimmer=5, shark=5, jellyfish=2, lobster=1, starfish=3, shell=6,
             octopus=5, penguin=3, sailor=2, seahorse=1, lighthouse=1, shoal=1, colony=1, captain=1,
             cast=1, mermaid=4)
COLOURS = dict(darkblue=10, lightblue=10, black=9, yellow=9, lightgreen=7, white=5, purple=5,
               lightgrey=4, lightorange=3, lightpink=3, orange=1)
(CRAB, BOAT, FISH, SWIMMER, SHARK, JELLYFISH, LOBSTER, STARFISH, SHELL, OCTOPUS, PENGUIN, SAILOR,
 SEAHORSE, LIGHTHOUSE, SHOAL, COLONY, CAPTAIN, CAST, MERMAID) = range(len(TYPES))

N_TYPES, N_COLOURS, N_CARDS = len(TYPES), len(COLOURS), sum(TYPES.values())
MAX_PLAYERS = 4
TARGET = np.array([0, 0, 40, 35, 30])       # points that win, by number of players


def make_deck():
    """The type and colour of every card, by card id."""
    left = COLOURS | {'white': COLOURS['white'] - TYPES['mermaid']}
    cards = []
    for name, count in TYPES.items():
        used = dict.fromkeys(COLOURS, 0)
        for _ in range(count):
            if name == 'mermaid':
                colour = 'white'
            else:
                colour = min((c for c in left if left[c]), key=lambda c: (used[c], -left[c]))
                left[colour] -= 1
                used[colour] += 1
            cards.append((list(TYPES).index(name), list(COLOURS).index(colour)))
    types, colours = zip(*cards)
    return np.array(types), np.array(colours)


TYPE, COLOUR = make_deck()

# ---------- scoring ----------

# Points for 0, 1, 2 ... cards of shell, octopus, penguin and sailor.
SET_POINTS = np.array([[0, 0, 2, 4, 6, 8, 10], [0, 0, 3, 6, 9, 12, 12], [0, 1, 3, 5, 5, 5, 5], [0, 0, 5, 5, 5, 5, 5]])
SET_SIZE = np.array([6, 5, 3, 2])


@njit
def score(types, colours):
    """Card points, from the number of cards of each type and colour."""
    lobster = min(types[LOBSTER], types[CRAB])
    duos = (lobster + (types[CRAB] - lobster) // 2 + types[BOAT] // 2 + types[FISH] // 2
            + min(types[SWIMMER], types[SHARK] + types[JELLYFISH]))
    points = duos + 2 * min(duos, types[STARFISH])

    seahorse = 0
    for s in range(len(SET_SIZE)):
        have = types[SHELL + s]
        points += SET_POINTS[s, have]
        if types[SEAHORSE] and 0 < have < SET_SIZE[s]:
            seahorse = max(seahorse, SET_POINTS[s, have + 1] - SET_POINTS[s, have])

    points += (seahorse + types[LIGHTHOUSE] * types[BOAT] + types[SHOAL] * types[FISH]
               + 2 * types[COLONY] * types[PENGUIN] + 3 * types[CAPTAIN] * types[SAILOR]
               + types[CAST] * types[CRAB])
    if types[MERMAID]:
        points += np.sort(colours)[::-1][:types[MERMAID]].sum()
    return points


# ---------- the state of a game ----------

# Where a card can be: HAND + player, PLAYED + player, PILE + 0 or 1.
DECK, HAND, PLAYED, PILE, DRAWN = 0, 1, 5, 9, 11

# Entries of Game.info.
PLAYERS, TURN, PHASE, DECK_SIZE, DRAWN_SIZE, CALLER, TURNS_LEFT, EXTRA_TURNS = range(8)

# What the player to move has to do.
TAKE, KEEP, PLAY, SEARCH, REVEAL = range(5)     # SEARCH a pile (crabs), REVEAL deck cards (lobster)


class Game(NamedTuple):
    info: np.ndarray        # see above; CALLER is who said LAST CHANCE, or -1
    total: np.ndarray       # points of each player, over all rounds
    gained: np.ndarray      # points of each player in the last round
    blocked: np.ndarray     # who is held up by a jellyfish
    where: np.ndarray       # place of each card
    known: np.ndarray       # hand cards that everyone has seen
    deck: np.ndarray        # card ids; the top is at DECK_SIZE - 1
    drawn: np.ndarray       # cards the player is choosing from
    piles: np.ndarray       # the two discard piles, bottom first
    size: np.ndarray        # their sizes


@njit
def new_game(players):
    info = np.zeros(8, np.int64)
    info[PLAYERS] = players
    return Game(
        info=info,
        total=np.zeros(MAX_PLAYERS, np.int64),
        gained=np.zeros(MAX_PLAYERS, np.int64),
        blocked=np.zeros(MAX_PLAYERS, np.bool_),
        where=np.zeros(N_CARDS, np.int64),
        known=np.zeros(N_CARDS, np.bool_),
        deck=np.zeros(N_CARDS, np.int64),
        drawn=np.zeros(5, np.int64),
        piles=np.zeros((2, N_CARDS), np.int64),
        size=np.zeros(2, np.int64),
    )


@njit
def start_round(game, starter):
    game.where[:] = DECK
    game.known[:] = False
    game.blocked[:] = False
    game.size[:] = 0
    game.deck[:] = np.random.permutation(N_CARDS)
    game.info[TURN], game.info[PHASE], game.info[DECK_SIZE] = starter, TAKE, N_CARDS
    game.info[CALLER], game.info[TURNS_LEFT], game.info[EXTRA_TURNS] = -1, 0, 0
    for pile in range(2):
        discard(game, pile, draw(game))


@njit
def draw(game):
    game.info[DECK_SIZE] -= 1
    return game.deck[game.info[DECK_SIZE]]


@njit
def draw_choice(game, count):
    """Lay out up to `count` cards from the deck to choose from."""
    count = min(count, game.info[DECK_SIZE])
    for i in range(count):
        game.drawn[i] = draw(game)
        game.where[game.drawn[i]] = DRAWN
    game.info[DRAWN_SIZE] = count


@njit
def discard(game, pile, card):
    game.piles[pile, game.size[pile]] = card
    game.size[pile] += 1
    game.where[card] = PILE + pile


@njit
def top(game, pile):
    return game.piles[pile, game.size[pile] - 1]


@njit
def take_from_pile(game, pile, card):
    cards = game.piles[pile, :game.size[pile]]
    at = np.flatnonzero(cards == card)[0]
    cards[at:-1] = cards[at + 1:].copy()
    game.size[pile] -= 1


@njit
def find(game, place, kind, other_than=-1):
    """A card of this type at this place, or -1."""
    for card in range(N_CARDS):
        if game.where[card] == place and TYPE[card] == kind and card != other_than:
            return card
    return -1


@njit
def has_hand(game, player):
    return (game.where == HAND + player).any()


@njit
def count_cards(game, player):
    """How many cards of each type and colour a player has, in hand and played."""
    types, colours = np.zeros(N_TYPES, np.int64), np.zeros(N_COLOURS, np.int64)
    for card in range(N_CARDS):
        if game.where[card] == HAND + player or game.where[card] == PLAYED + player:
            types[TYPE[card]] += 1
            colours[COLOUR[card]] += 1
    return types, colours


# ---------- the end of a round ----------

NOT_OVER, STOP, LAST_CHANCE, EMPTY_DECK, MERMAIDS = range(-1, 4)


@njit
def score_round(game, ending, ender):
    """Hand out the points of a round. Returns the winner of the game, or -1."""
    n = game.info[PLAYERS]
    if ending == MERMAIDS:
        return ender
    if ending == EMPTY_DECK:
        return -1

    points, bonus = np.zeros(n, np.int64), np.zeros(n, np.int64)
    for p in range(n):
        types, colours = count_cards(game, p)
        points[p], bonus[p] = score(types, colours), colours.max()

    bet_won = points[ender] == points.max()
    for p in range(n):
        gained = points[p]
        if ending == LAST_CHANCE:
            if p == ender:
                gained = points[p] + bonus[p] if bet_won else bonus[p]
            elif bet_won:
                gained = bonus[p]
        game.gained[p] = gained
        game.total[p] += gained

    winner = 0
    for p in range(1, n):
        if (game.total[p], game.gained[p]) > (game.total[winner], game.gained[winner]):
            winner = p
    return winner if game.total[winner] >= TARGET[n] else -1
