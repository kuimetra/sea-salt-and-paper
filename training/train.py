"""Teach the computer players by self-play and write the result to ../model.js.

    python training/train.py                start from nothing
    python training/train.py --fine-tune    improve checkpoint.npz in small steps

Fine-tuning replaces the saved network only if the new one clearly beats it.
"""
import argparse
import os
import time
from pathlib import Path

import jax
import numpy as np
from numba import set_num_threads

import network
from features import N_FEATURES, N_TOTALS_FEATURES
from selfplay import match, self_play

HERE = Path(__file__).parent


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    add = parser.add_argument
    add('--fine-tune', action='store_true')
    add('--minutes', type=float, default=30)
    add('--workers', type=int, default=max(1, (os.cpu_count() or 2) // 2), help='threads that play games')
    add('--rate', type=float, help='first learning rate (default 1e-3, or 3e-4 to fine-tune)')
    add('--explore', type=float, help='first share of random moves (default 0.08, or 0.03 to fine-tune)')
    add('--lam', type=float, default=.8, help='1 learns from results only, 0 from the next estimate')
    add('--seed', type=int, default=1)
    add('--checkpoint', type=Path, default=HERE / 'checkpoint.npz')
    add('--out', type=Path, default=HERE.parent / 'model.js')
    args = parser.parse_args()
    args.rate = args.rate or (3e-4 if args.fine_tune else 1e-3)
    args.explore = args.explore or (.03 if args.fine_tune else .08)
    return args


def fade(first, last, done):
    return first + (last - first) * done


class Training:
    def __init__(self, args):
        self.args = args
        self.rng = np.random.default_rng(args.seed)
        if args.fine_tune:
            players, totals = network.load(args.checkpoint, 'net', 'totals')
        else:
            keys = jax.random.split(jax.random.key(args.seed))
            players = network.init(keys[0], N_FEATURES, 128, 48, active_inputs=60)
            totals = network.init(keys[1], N_TOTALS_FEATURES, 32, 16)
        self.player = network.Learner(players)      # values positions during a round
        self.totals = network.Learner(totals)       # values the totals between rounds
        self.rival = self.player.average            # what reports compare with
        self.rounds = 0

    def seed(self):
        return int(self.rng.integers(1 << 30))

    def iterate(self, done):
        """Play some games and learn from them. `done` runs from 0 to 1 over the training."""
        args = self.args
        rate = fade(args.rate, args.rate * .03, done)
        explore = fade(args.explore, args.explore / 8, done)
        decisions, totals, self.endings = self_play(
            self.player.params, self.totals.average, args.workers, explore, args.lam, self.seed())
        self.player.learn(*decisions, rate, self.rng)
        self.totals.learn(*totals, rate, self.rng)
        self.rounds += self.endings.sum()

    def win_rate(self, players, games):
        return match(self.player.average, self.rival, self.totals.average, players, games, self.seed(),
                     self.args.workers)

    def report(self, minutes):
        stop, last_chance, empty, mermaids = self.endings / self.endings.sum()
        rival = 'the start' if self.args.fine_tune else 'the last report'
        print(f'{minutes:5.1f} min  {self.rounds:8d} rounds  wins {self.win_rate(2, 2000):.1%} against {rival}  '
              f'(rounds end by stop {stop:.0%}, last chance {last_chance:.0%}, empty deck {empty:.0%}, '
              f'mermaids {mermaids:.1%})', flush=True)

    def clearly_better(self, games=12_000):
        """Is the network stronger than its rival, over all numbers of players?"""
        z = []
        for players in (2, 3, 4):
            wins, even = self.win_rate(players, games), 1 / players
            z.append((wins - even) / np.sqrt(even * (1 - even) / games))
            print(f'{players} players: wins {wins:.1%} of {games} games (even is {even:.1%}, z = {z[-1]:+.1f})',
                  flush=True)
        return sum(z) / np.sqrt(len(z)) > 3

    def save(self):
        network.save(self.args.checkpoint, net=self.player.average, totals=self.totals.average)
        network.export_js(self.args.out, self.player.average)

    def run(self):
        start, next_report, done = time.time(), 1., 0.
        while done < 1:
            self.iterate(done)
            minutes = (time.time() - start) / 60
            done = min(1., minutes / self.args.minutes)
            if minutes >= next_report or done == 1:
                self.report(minutes)
                next_report = minutes + max(1., self.args.minutes / 12)
                if not self.args.fine_tune:
                    self.rival = self.player.average
                    self.save()
        if self.args.fine_tune:
            if self.clearly_better():
                self.save()
                print('Clearly better: saved.')
            else:
                print('Not clearly better: the saved network was left as it was.')


if __name__ == '__main__':
    args = parse_args()
    set_num_threads(args.workers)
    Training(args).run()
