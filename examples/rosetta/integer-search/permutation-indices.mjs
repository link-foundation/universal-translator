import { chunks, select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';
import {
  moves,
  inverse,
  decompose,
  order,
  signature,
} from '../permutation-cycles.mjs';
import { digits, unrank } from '../factoradic.mjs';

// The two programs follow the same letters in opposite directions.
// Five base-16 positions fit comfortably in one signed integer.
function inputs(lines, emit) {
  const groups = lines.map((line) => chunks(line, 5, 16));
  return ['first', 'second', 'third']
    .map((name, i) =>
      indent(
        emit(
          'day',
          groups.map((row) => row[i])
        ).replaceAll('packed', name)
      )
    )
    .join('\n');
}

export const permutationCycles = {
  pageid: 14235,
  revision: 417223,
  expected: moves.flatMap((line) => {
    const cycles = decompose(line);
    const lengths = line.map(
      (_, i) => cycles.find((cycle) => cycle.includes(i + 1))?.length ?? 1
    );
    return [...lengths, order(cycles), signature(cycles) === 1 ? 0 : 1];
  }),
  stdoutFormat: 'decimal-lines',
  js: `let day = 0;
while (day < 7) {
  let first = 0;
  let second = 0;
  let third = 0;
${inputs(moves, select)}
  let start = 1;
  let period = 1;
  let odd = 0;
  while (start <= 15) {
    let current = start;
    let span = 0;
    let smallest = start;
    let walking = 1;
    while (walking === 1) {
      let index = current - 1;
      let code = first;
      if (index >= 5) {
        code = second;
      }
      if (index >= 10) {
        code = third;
      }
      let skip = index % 5;
      while (skip > 0) {
        code = Math.trunc(code / 16);
        skip = skip - 1;
      }
      current = code % 16;
      span = span + 1;
      if (current < smallest) {
        smallest = current;
      }
      if (current === start) {
        walking = 0;
      }
    }
    console.log(span);
    if (smallest === start) {
      if (span % 2 === 0) {
        odd = 1 - odd;
      }
      let multiple = period;
      while (multiple % span !== 0) {
        multiple = multiple + period;
      }
      period = multiple;
    }
    start = start + 1;
  }
  console.log(period);
  console.log(odd);
  day = day + 1;
}`,
  python: `day = 0
while day < 7:
    first = 0
    second = 0
    third = 0
${inputs(moves.map(inverse), lookup)}
    period = 1
    odd = 0
    origin = 1
    while origin <= 15:
        current = origin
        smaller = 0
        span = 0
        walking = 1
        while walking == 1:
            code = first
            skip = current - 1
            if current > 5:
                code = second
                skip = current - 6
            if current > 10:
                code = third
                skip = current - 11
            while skip > 0:
                code = code // 16
                skip = skip - 1
            current = code % 16
            span = span + 1
            if current < origin:
                smaller = 1
            if current == origin:
                walking = 0
        print(span)
        if smaller == 1:
            odd = 1 - odd
        left = period
        right = span
        while right > 0:
            rest = left % right
            left = right
            right = rest
        period = period // left
        period = period * span
        origin = origin + 1
    print(period)
    print(odd)
    day = day + 1`,
};

// Encode DDD -> ABCD as DDDABCD, with leading zeroes implicit.
// The native example also counts leaves and deals the three full decks.
export const factoradic = {
  pageid: 12168,
  revision: 417294,
  expected: [
    ...Array.from({ length: 24 }, (_, rank) => {
      const code = digits(rank, 4);
      return Number([...code, ...unrank('0123', code)].join(''));
    }),
    39916800,
  ],
  stdoutFormat: 'decimal-lines',
  js: `let rank = 0;
while (rank < 24) {
  let rest = rank;
  let size = 4;
  let pool = 123;
  let power = 1000;
  let weight = 6;
  let code = 0;
  let result = 0;
  while (size > 1) {
    let digit = Math.trunc(rest / weight);
    rest = rest % weight;
    code = code * 10 + digit;
    let place = power;
    while (digit > 0) {
      place = Math.trunc(place / 10);
      digit = digit - 1;
    }
    let prefix = Math.trunc(pool / place);
    result = result * 10 + prefix % 10;
    pool = Math.trunc(prefix / 10) * place + pool % place;
    size = size - 1;
    power = Math.trunc(power / 10);
    weight = Math.trunc(weight / size);
  }
  result = result * 10 + pool;
  console.log(code * 10000 + result);
  rank = rank + 1;
}
let count = 1;
let width = 2;
while (width <= 11) {
  count = count * width;
  width = width + 1;
}
console.log(count);`,
  python: `a = 0
while a < 4:
    b = 0
    while b < 4:
        if b != a:
            c = 0
            while c < 4:
                if c != a:
                    if c != b:
                        d = 6 - a
                        d = d - b
                        d = d - c
                        row = a * 10
                        row = row + b
                        if a < b:
                            row = row - 1
                        row = row * 10
                        if c > d:
                            row = row + 1
                        row = row * 10
                        row = row + a
                        row = row * 10
                        row = row + b
                        row = row * 10
                        row = row + c
                        row = row * 10
                        row = row + d
                        print(row)
                c = c + 1
        b = b + 1
    a = a + 1
total = 24
n = 11
while n > 4:
    total = total * n
    n = n - 1
print(total)`,
};
