// Breadth-first search with explicit stack strings, independent of the
// integer representation and hash tables in priority/pancakes.mjs.
// Run with node --max-old-space-size=96 examples/rosetta/pancake-numbers.mjs
import assert from 'node:assert/strict';
import { pancakes } from './priority/pancakes.mjs';

function flip(deck, k) {
  return [...deck.slice(0, k)].reverse().join('') + deck.slice(k);
}

function greedy(deck) {
  let flips = 0;
  for (let size = deck.length; size > 1; size--) {
    const pos = deck.indexOf(String(size));
    if (pos === size - 1) {
      continue;
    }
    if (pos > 0) {
      deck = flip(deck, pos + 1);
      flips++;
    }
    deck = flip(deck, size);
    flips++;
  }
  assert.equal(deck, '123456789'.slice(0, deck.length));
  return flips;
}

let total = 1;
for (let size = 1; size <= 9; size++) {
  total *= size;
  const start = '123456789'.slice(0, size);
  const seen = new Set([start]);
  let layer = [start];
  let depth = 0;
  while (layer.length) {
    const next = [];
    for (const deck of layer) {
      for (let k = 2; k <= size; k++) {
        const neighbor = flip(deck, k);
        if (!seen.has(neighbor)) {
          seen.add(neighbor);
          next.push(neighbor);
        }
      }
    }
    if (!next.length) {
      assert.equal(seen.size, total);
      const witness = layer[0];
      const row = [size, depth, witness, greedy(witness)].join(' ');
      assert.equal(row, pancakes.expected[size - 1]);
      console.log(row);
    }
    layer = next;
    depth++;
  }
}
