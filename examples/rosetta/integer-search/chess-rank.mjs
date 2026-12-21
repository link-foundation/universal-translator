import { lookup, pack, select } from './packed.mjs';
import { indent } from './primes.mjs';

const ranks = ['QNRBBNKR', 'RNBQKBNR', 'RQNBBKRN', 'RNQBBKRN'];
const boards = ranks.map((rank) =>
  pack(
    [...rank].map((piece) => ' BQNRK'.indexOf(piece)),
    6
  )
);

export const chessRank = {
  pageid: 13869,
  revision: 417308,
  expected: [105, 518, 601, 617],
  js: `for (let sample = 0; sample < ${boards.length}; sample++) {
  let packed = 0;
${indent(select('sample', boards))}
  let light = 0;
  let dark = 0;
  let queen = 0;
  let first = 5;
  let second = 5;
  let free = 0;
  for (let file = 0; file < 8; file++) {
    const piece = packed % 6;
    packed = Math.trunc(packed / 6);
    if (piece === 1) {
      if (file % 2 === 0) {
        dark = Math.trunc(file / 2);
      }
      if (file % 2 === 1) {
        light = Math.trunc(file / 2);
      }
    }
    if (piece === 2) {
      queen = free;
    }
    if (piece === 3) {
      first = second;
      second = free;
    }
    if (piece > 2) {
      free++;
    }
  }
  let pair = second - first - 1;
  for (let earlier = 0; earlier < first; earlier++) {
    pair += 4 - earlier;
  }
  console.log(96 * pair + 16 * queen + 4 * dark + light);
}`,
  // Build a five-bit knight mask and enumerate pairs in lexical order.
  python: `sample = 0
while sample < ${boards.length}:
${indent(lookup('sample', boards))}
    bishops = 0
    queen = 0
    spaces = 0
    knights = 0
    place = 1
    file = 0
    while file < 8:
        item = packed % 6
        packed = packed // 6
        if item == 1:
            slot = file // 2
            color = file % 2
            if color == 0:
                slot = slot * 4
            bishops = bishops + slot
        if item == 2:
            queen = spaces
        if item == 3:
            knights = knights + place
        if item > 2:
            place = place * 2
        if item > 1:
            spaces = spaces + 1
        file = file + 1
    pair = 0
    found = 0
    first = 1
    while first < 16:
        second = first * 2
        while second <= 16:
            combination = first + second
            if combination == knights:
                found = pair
            pair = pair + 1
            second = second * 2
        first = first * 2
    id = found * 6
    id = id + queen
    id = id * 16
    id = id + bishops
    print(id)
    sample = sample + 1`,
};
