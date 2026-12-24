"""`njit` from numba, with a cache that is renewed whenever a file in this folder changes.

numba only notices changes in the file that holds a function, not in the files it calls.
"""
import hashlib
import os
from functools import partial
from pathlib import Path

HERE = Path(__file__).parent
_version = hashlib.sha1(b''.join(f.read_bytes() for f in sorted(HERE.glob('*.py')))).hexdigest()[:12]
os.environ['NUMBA_CACHE_DIR'] = str(HERE / '__pycache__' / f'numba-{_version}')

import numba  # noqa: E402  (it reads the variable above when imported)

njit = partial(numba.njit, cache=True)
