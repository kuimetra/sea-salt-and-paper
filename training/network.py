"""The neural networks, trained with JAX and Optax."""
import base64
import json

import jax
import jax.numpy as jnp
import numpy as np
import optax

BATCH = 1024
AVERAGING = .999        # how slowly the averaged network follows the trained one


def init(key, inputs, *hidden, active_inputs=None):
    """Random weights for a fully connected network with one output: (w1, b1, w2, b2, ...).

    `active_inputs` is how many inputs are usually not zero, if that is far from all.
    """
    sizes = [inputs, *hidden, 1]
    gains = [np.sqrt(inputs / (active_inputs or inputs)), *[1.4] * (len(hidden) - 1), .1]
    params = []
    for key, gain, a, b in zip(jax.random.split(key, len(gains)), gains, sizes, sizes[1:]):
        params += [gain / np.sqrt(a) * jax.random.normal(key, (a, b)), jnp.zeros(b)]
    return tuple(params)


def logits(params, x):
    *hidden, w, b = params
    for weights, bias in zip(hidden[::2], hidden[1::2]):
        x = jax.nn.relu(x @ weights + bias)
    return (x @ w + b)[:, 0]


def loss(params, x, y):
    return optax.sigmoid_binary_cross_entropy(logits(params, x), y).mean()


adam = optax.inject_hyperparams(optax.adam)(learning_rate=0.)


@jax.jit
def update(params, average, state, x, y, rate):
    state.hyperparams['learning_rate'] = rate
    updates, state = adam.update(jax.grad(loss)(params, x, y), state)
    params = optax.apply_updates(params, updates)
    step = state.count
    average = optax.incremental_update(params, average, jnp.maximum(1 - AVERAGING, 10 / (step + 10)))
    return params, average, state


class Learner:
    """A network in training. `average` is a smoothed copy of the weights, which plays better."""

    def __init__(self, params):
        self._params = self._average = jax.tree.map(jnp.asarray, params)
        self._state = adam.init(self._params)

    def learn(self, x, y, rate, rng):
        """One pass over the data in random batches."""
        order = rng.permutation(len(y))
        for i in range(0, max(1, len(y) - BATCH + 1), BATCH):
            batch = order[i:i + BATCH]
            self._params, self._average, self._state = update(
                self._params, self._average, self._state, x[batch], y[batch], rate)

    # Plain arrays, as the numba code needs them.
    params = property(lambda self: as_arrays(self._params))
    average = property(lambda self: as_arrays(self._average))


def as_arrays(params):
    return tuple(np.array(p, np.float32) for p in params)


# ---------- files ----------

def save(path, **networks):
    np.savez(path, **{f'{name}{i}': p for name, params in networks.items() for i, p in enumerate(params)})


def load(path, *names):
    with np.load(path) as file:
        return [tuple(file[f'{name}{i}'] for i in range(sum(key.startswith(name) for key in file)))
                for name in names]


HEADER = '/* What the computer players learned. Written by training/train.py; do not edit. */\n'
ASSIGN = '(typeof globalThis !== "undefined" ? globalThis : this).SSPModel = '


def export_js(path, params):
    """Weights as 16-bit integers with one scale per array, small enough to load with the page."""
    layers = []
    for p in params:
        scale = float(np.abs(p).max()) / 32767 or 1.
        data = base64.b64encode(np.round(p / scale).astype('<i2').tobytes()).decode()
        layers.append(dict(shape=p.shape, scale=scale, data=data))
    path.write_text(f'{HEADER}{ASSIGN}{json.dumps(layers)};\n')


def import_js(path):
    layers = json.loads(path.read_text().split(ASSIGN)[1].rstrip(';\n'))
    return tuple((np.frombuffer(base64.b64decode(p['data']), '<i2') * p['scale']).astype(np.float32).reshape(p['shape'])
                 for p in layers)
