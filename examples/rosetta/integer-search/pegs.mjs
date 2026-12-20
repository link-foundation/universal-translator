import { select } from './packed.mjs';
import { indent } from './primes.mjs';

const holes = 'ABCDEFGH';
const edges = [
  'AC',
  'AD',
  'AE',
  'BD',
  'BE',
  'BF',
  'CD',
  'DE',
  'EF',
  'CG',
  'DG',
  'DH',
  'EG',
  'EH',
  'FH',
];
const adjacent = [...holes].map((letter) =>
  Number(
    [...holes]
      .flatMap((other, i) =>
        edges.includes(letter + other) || edges.includes(other + letter)
          ? [i + 1]
          : []
      )
      .join('')
  )
);

export const pegs = {
  pageid: 10337,
  revision: 414018,
  expected: [3, 4, 7, 1, 8, 2, 5, 6],
  // Find a path through all holes in the complement graph. D and E
  // have only one allowed neighbor each, so orient the path from D.
  js: `let path = 4;
let candidate = 1;
while (path < 10000000) {
  if (candidate > 8) {
    candidate = path % 10 + 1;
    path = Math.trunc(path / 10);
  } else {
    const index = path % 10 - 1;
    let packed = 0;
${indent(select('index', adjacent), 2)}
    let allowed = 1;
    while (packed > 0) {
      if (packed % 10 === candidate) {
        allowed = 0;
      }
      packed = Math.trunc(packed / 10);
    }
    let previous = path;
    while (previous > 0) {
      if (previous % 10 === candidate) {
        allowed = 0;
      }
      previous = Math.trunc(previous / 10);
    }
    if (allowed === 1) {
      path = path * 10 + candidate;
      candidate = 1;
    } else {
      candidate++;
    }
  }
}
for (let hole = 1; hole <= 8; hole++) {
  let rest = path;
  let number = 8;
  while (rest % 10 !== hole) {
    number--;
    rest = Math.trunc(rest / 10);
  }
  console.log(number);
}`,
  // With D=1 and E=8 the only holes for 2 and 7 are F and C.
  // The remaining four holes have no edges between them. Place 3
  // away from F and 6 away from C, choosing the earliest A,B,G,H
  // placement that satisfies those two conditions.
  python: `d = 1
e = 8
f = d + 1
c = e - 1
a = 3
solved = 0
while a <= 5:
    b = 4
    while b <= 6:
        g = 3
        while g <= 5:
            if a != b:
                if a != g:
                    if b != g:
                        total = a + b
                        total = total + g
                        h = 18 - total
                        if h > 3:
                            if solved == 0:
                                print(a)
                                print(b)
                                print(c)
                                print(d)
                                print(e)
                                print(f)
                                print(g)
                                print(h)
                                solved = 1
            g = g + 1
        b = b + 1
    a = a + 1`,
};
