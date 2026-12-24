/* Loads the game in Node or in the JavaScript shell of macOS, for check.py. */
if (typeof require !== 'undefined') {
  globalThis.SSP = require('./engine.js');
  globalThis.SSPAI = require('./ai.js');
  globalThis.print = console.log;
} else {
  // The macOS shell has no atob.
  globalThis.atob = text => {
    const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out = '', bits = 0, count = 0;
    for (const c of text.replace(/=+$/, '')) {
      bits = (bits << 6 | digits.indexOf(c)) & 0xffffff;
      count += 6;
      if (count >= 8) out += String.fromCharCode(bits >> (count -= 8) & 255);
    }
    return out;
  };
  for (const file of ['engine', 'model', 'ai']) load(`${file}.js`);
}

// Games with 2, 3 and 4 players; prints a fifth of all options the AI considered.
function playGames() {
  for (let i = 0; i < 9; i++) {
    const game = new SSP.Game(['a', 'b', 'c', 'd'].slice(0, 2 + i % 3));
    while (game.phase !== 'gameOver') {
      if (game.phase === 'roundEnd') game.nextRound();
      else if (game.canSkipTake()) SSPAI.step(game);
      else {
        const options = SSPAI.options(game);
        for (const { v, move } of options) {
          if (Math.random() > .2) continue;
          const x = SSPAI.features(v, move);
          print(JSON.stringify({ v, move, x, value: SSPAI.value(x) }));
        }
        // Mostly the AI's own moves, with some random ones to reach odd positions.
        if (Math.random() < .3) options[Math.floor(Math.random() * options.length)].run();
        else SSPAI.step(game);
      }
    }
  }
}

/* SCRIPT */
