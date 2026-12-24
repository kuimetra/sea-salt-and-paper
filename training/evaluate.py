"""The strength measurements in the paper, played with the browser code.

    python training/evaluate.py                 all tables
    python training/evaluate.py --games 200     a quicker, rougher version

The old computer player, which the network replaced, is kept in old_ai.js.
"""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from math import sqrt
from pathlib import Path

from check import run_js

HERE = Path(__file__).parent
PROCESSES = 8

# `net` is the script's name for the current computer player, `old` for the one it replaced.
PLAY = '''
const net = SSPAI;
load('training/old_ai.js');
const old = SSPAI;
const full = g => net.step(g, Infinity, 0);
const as = (memory, misjudge) => g => net.step(g, memory, misjudge);
const players = {{ full, game: g => net.step(g), old: g => old.step(g) }};
const test = {test}, rival = {rival}, n = {n};
let wins = 0;
for (let k = {first}; k < {first} + {games}; k++) {{
  const seat = k % n, starter = Math.floor(k / n) % n;
  const game = new SSP.Game(['a', 'b', 'c', 'd'].slice(0, n));
  if (starter) {{ game.round = 0; game.log = []; game.startRound(starter); }}
  while (game.phase !== 'gameOver') {{
    if (game.phase === 'roundEnd') game.nextRound();
    else (game.turn === seat ? test : rival)(game);
  }}
  wins += game.result.winner === seat;
}}
print(JSON.stringify(wins));
'''


def match(pool, test, rival, n, games):
    """Share of games one `test` player wins against n - 1 `rival` players, in percent."""
    each = games // PROCESSES
    scripts = [PLAY.format(test=test, rival=rival, n=n, first=i * each, games=each) for i in range(PROCESSES)]
    wins = sum(result[0] for result in pool.map(run_js, scripts))
    share = wins / (each * PROCESSES)
    return dict(won=round(100 * share, 1), interval=round(196 * sqrt(share * (1 - share) / (each * PROCESSES)), 1),
                games=each * PROCESSES)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--games', type=int, default=2000)
    parser.add_argument('--only', help='one table: results, human, memory or sigma')
    parser.add_argument('--out', type=Path, help='also write the numbers to this file')
    args = parser.parse_args()

    tables = dict(
        results=[(f'{n} players', 'players.full', 'players.old', n) for n in (2, 3, 4)],
        human=[(f'{n} players', 'players.game', 'players.old', n) for n in (2, 3, 4)],
        memory=[('none', 'as(0, 0)', 'players.full', 2), ('fading', 'as(10, 0)', 'players.full', 2)],
        sigma=[(f'{s} against {name}', f'as(10, {s})', f'players.{name}', 2)
               for s in (.02, .03, .06, .1) for name in ('old', 'full')])
    numbers = {}
    with ThreadPoolExecutor(PROCESSES) as pool:
        for table, rows in tables.items():
            if args.only and table != args.only:
                continue
            for label, test, rival, n in rows:
                result = numbers[f'{table}: {label}'] = match(pool, test, rival, n, args.games)
                print(f"{table:8} {label:18} {result['won']:5.1f} ± {result['interval']} % of {result['games']}",
                      flush=True)
    if args.out:
        args.out.write_text(json.dumps(numbers, indent=1))


if __name__ == '__main__':
    main()
