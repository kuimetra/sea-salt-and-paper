# Sea Salt & Paper

A browser version of the card game, for one player against up to three computer
opponents. [Play it here](https://kuimetra.github.io/sea-salt-and-paper/).

## Run locally

Open `index.html` in a browser.

## Files

| File        | What it does             |
|-------------|--------------------------|
| `engine.js` | Rules and scoring        |
| `ai.js`     | Computer opponents       |
| `model.js`  | What they learned        |
| `training/` | Python that teaches them |
| `paper/`    | How they learned (PDF)   |
| `ui.js`     | Game screen and controls |
| `cards.js`  | Card artwork             |
| `toggle.js` | Theme button animation   |
| `style.css` | Layout and themes        |

## Computer opponents

The computer players learned the game by reinforcement learning: a small neural
network played itself over and over, each time nudging its estimate of the chance
of winning the game towards what happened next (TD(λ)). When it plays, it rates the
position after every possible move and picks the best. It never sees hidden cards.

Training runs in Python; the browser only needs the result, `model.js`.

    python3 -m venv training/.venv && source training/.venv/bin/activate
    pip install -r training/requirements.txt
    python training/train.py                # 30 minutes; add --fine-tune to improve it
    python training/check.py                # ai.js and Python agree?

| File in `training/` | What it does                                        |
|---------------------|-----------------------------------------------------|
| `rules.py`          | The rules and the state of a game                   |
| `moves.py`          | Listing the possible moves and carrying them out    |
| `features.py`       | What the network sees                               |
| `selfplay.py`       | Playing games to learn from, or to measure strength |
| `network.py`        | The neural networks, with JAX and Optax             |
| `train.py`          | The training itself                                 |
| `evaluate.py`       | The strength measurements in the paper              |
| `old_ai.js`         | The computer player the network replaced            |

Playing the games is compiled with Numba, which makes it fast enough for a laptop.

After changing the rules in `engine.js`, change `training/rules.py` and `moves.py` too and retrain.

## Credits

This is an unofficial fan project; the rules are in `main_rules.pdf`.

Sea Salt & Paper designed by Bruno Cathala & Théo Rivière, published by Bombyx.

Built with the help of [Claude Code](https://claude.com/claude-code) (Claude Opus 5.6).
