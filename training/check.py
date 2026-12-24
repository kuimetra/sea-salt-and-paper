"""Check that ai.js sees and judges positions exactly like the Python it was trained with.

ai.js plays some games against itself and prints options it considered; Python then works out
the same inputs and values. Needs Node, or macOS, which has a JavaScript shell of its own.
"""
import json
import shutil
import subprocess
from collections import Counter
from pathlib import Path

import numpy as np

import network
from features import EVENTS, N_FEATURES, features
from rules import (CALLER, COLOUR, COLOURS, DECK_SIZE, EXTRA_TURNS, HAND, N_CARDS, PILE, PLAYED, TURNS_LEFT, TYPE,
                   TYPES, new_game)
from selfplay import value

HERE = Path(__file__).parent
MAC_SHELL = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'


def run_js(script):
    """Run a script that sees SSP and SSPAI; returns what it prints with `print`, line by line as JSON."""
    code = (HERE / 'check.js').read_text().replace('/* SCRIPT */', script)
    command = ['node', '-e'] if shutil.which('node') else [MAC_SHELL, '-e']
    done = subprocess.run([*command, code], cwd=HERE.parent, check=True, capture_output=True, text=True)
    return [json.loads(line) for line in done.stdout.splitlines()]


def rebuild(view, rng):
    """The Python version of a position, from what ai.js could see of it."""
    def ids(cards):
        return [card['id'] for card in cards]

    me, n = view['me'], view['n']
    game = new_game(n)
    game.info[[DECK_SIZE, EXTRA_TURNS, CALLER, TURNS_LEFT]] = view['deck'], view['extra'], view['caller'], view['left']
    game.total[:n], game.blocked[:n] = view['total'], view['blocked']
    game.where[:] = -1
    game.where[ids(view['hand'])] = HAND + me
    for p in range(n):
        game.where[ids(view['played'][p])] = PLAYED + p
        game.where[ids(view['known'][p])] = HAND + p
        game.known[ids(view['known'][p])] = True
    for i, pile in enumerate(view['piles']):
        game.where[ids(pile)] = PILE + i
        game.piles[i, :len(pile)] = ids(pile)
        game.size[i] = len(pile)

    # Hidden cards in other hands: any unseen ones will do, since they must not matter.
    unseen = list(rng.permutation(np.flatnonzero(game.where < 0)))
    game.where[unseen] = 0
    for p in range(n):
        if p != me:
            for _ in range(view['held'][p] - len(view['known'][p])):
                game.where[unseen.pop()] = HAND + p
    return game


def check_deck():
    [deck] = run_js('print(JSON.stringify(SSP.makeDeck()))')
    ours = [(list(TYPES)[t], list(COLOURS)[c]) for t, c in zip(TYPE, COLOUR)]
    assert ours == [(card['type'], card['colour']) for card in deck], 'the decks differ'
    assert len(deck) == N_CARDS


def check_positions():
    net, rng = network.import_js(HERE.parent / 'model.js'), np.random.default_rng()
    positions = run_js('playGames()')
    worst = 0
    for position in positions:
        view, event = position['v'], position['move']
        ours, theirs = np.zeros(N_FEATURES, np.float32), np.array(position['x'], np.float32)
        features(rebuild(view, rng), view['me'], EVENTS.index(event), ours)
        assert len(ours) == len(theirs), 'different numbers of inputs'
        wrong = np.flatnonzero(np.abs(ours - theirs) > 1e-5)
        assert not len(wrong), f'inputs {wrong} differ for "{event}": {ours[wrong]} and {theirs[wrong]} in {view}'
        worst = max(worst, abs(value(net, ours) - position['value']))
    assert worst < 1e-4, f'values differ by up to {worst}'
    print(f'{len(positions)} positions agree (largest difference in value {worst:.1e})')
    print(dict(Counter(position['move'] for position in positions)))


if __name__ == '__main__':
    check_deck()
    check_positions()
