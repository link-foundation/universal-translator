// Exhaust every initial order, including ones whose first card is already 1.
// Check the on-demand search against complete decks and count the permutations.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

function play(deck, work) {
  work.set(deck);
  let flips = 0;
  while (work[0] !== 1) {
    for (let i = 0, j = work[0] - 1; i < j; i++, j--) {
      const first = work[i];
      work[i] = work[j];
      work[j] = first;
    }
    flips++;
  }
  return flips;
}

function maximum(n) {
  const deck = Uint8Array.from({ length: n }, (_, i) => i + 1);
  const work = new Uint8Array(n);
  let best = 0;
  let tested = 0;
  function enumerate(k) {
    if (k === 1) {
      best = Math.max(best, play(deck, work));
      tested++;
      return;
    }
    for (let i = 0; i < k; i++) {
      if (i) {
        const pos = k % 2 ? 0 : i - 1;
        const card = deck[pos];
        deck[pos] = deck[k - 1];
        deck[k - 1] = card;
      }
      enumerate(k - 1);
    }
  }
  enumerate(n);
  assert.equal(
    tested,
    deck.reduce((total, x) => total * x, 1)
  );
  return best;
}

assert.equal(play([2, 4, 1, 3], new Uint8Array(4)), 4);
const rows = Array.from({ length: 10 }, (_, i) => `${i + 1} ${maximum(i + 1)}`);
console.log(rows.join('\n'));
if (process.argv.includes('--check')) {
  const path = new URL('../../examples/rosetta/9105.json', import.meta.url);
  const { runs } = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(runs[0].stdout, `${rows.join('\n')}\n`);
}
