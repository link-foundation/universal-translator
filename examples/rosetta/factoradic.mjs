// Rosetta Code 12168. The last digit has radix 2. There is only one
// possible choice left after that digit, so we omit the radix-1 zero.
export function digits(rank, size) {
  const result = [];
  for (let radix = 2; radix <= size; radix++) {
    result.push(rank % radix);
    rank = Math.floor(rank / radix);
  }
  return result.reverse();
}

function choose(items, start, end) {
  const item = items[end];
  for (let i = end; i > start; i--) {
    items[i] = items[i - 1];
  }
  items[start] = item;
}

export function unrank(items, code) {
  const permutation = [...items];
  code.forEach((digit, i) => choose(permutation, i, i + digit));
  return permutation;
}

// Visit each leaf once. Share the rotations of common prefixes and
// restore the suffix before trying the next digit. Copy the buffer in
// the callback if you need to keep the permutation.
export function enumerate(items, visit) {
  const buffer = [...items];
  function walk(start) {
    if (start >= buffer.length - 1) {
      visit(buffer);
      return;
    }
    for (let end = start; end < buffer.length; end++) {
      choose(buffer, start, end);
      walk(start + 1);
      const first = buffer[start];
      for (let i = start; i < end; i++) {
        buffer[i] = buffer[i + 1];
      }
      buffer[end] = first;
    }
  }
  walk(0);
}

export const deck = [...'♠♥♦♣'].flatMap((suit) =>
  ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'].map(
    (rank) => rank + suit
  )
);

export const shuffles = [
  '39.49.7.47.29.30.2.12.10.3.29.37.33.17.12.31.29.34.17.25.2.4.25.4.1.14.20.6.21.18.1.1.1.4.0.5.15.12.4.3.10.10.9.1.6.5.5.3.0.0.0'
    .split('.')
    .map(Number),
  '51.48.16.22.3.0.19.34.29.1.36.30.12.32.12.29.30.26.14.21.8.12.1.3.10.4.7.17.6.21.8.12.15.15.13.15.7.3.12.11.9.5.5.6.6.3.4.0.3.2.1'
    .split('.')
    .map(Number),
  Array.from({ length: 51 }, (_, i) => ((i + 5) * 17) % (52 - i)),
];

if (import.meta.main) {
  for (let rank = 0; rank < 24; rank++) {
    const code = digits(rank, 4);
    console.log(code.join('.'), '->', unrank('0123', code).join(''));
  }
  let count = 0;
  enumerate(
    Array.from({ length: 11 }, (_, i) => i),
    () => {
      count++;
    }
  );
  console.log('11 positions', count);
  for (const code of shuffles) {
    console.log(code.join('.'), '->', unrank(deck, code).join(''));
  }
}
