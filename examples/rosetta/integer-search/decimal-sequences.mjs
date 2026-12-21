// Take eight terms, the longest prefix whose decimal terms are all
// representable in a signed 32-bit local. Compare digit grouping with
// a regular expression over text.
const terms = ['1'];
while (terms.length < 8) {
  terms.push(
    terms.at(-1).replace(/(.)\1*/gu, (run) => `${run.length}${run[0]}`)
  );
}

export const lookAndSay = {
  pageid: 1967,
  revision: 419127,
  expected: terms.map(Number),
  // Read the most significant digit first and extend the result on the right.
  js: `let current = 1;
console.log(current);
for (let generation = 1; generation < 8; generation++) {
  let place = 1;
  while (place * 10 <= current) {
    place *= 10;
  }
  let term = 0;
  let previous = Math.trunc(current / place);
  let length = 0;
  while (place > 0) {
    let digit = Math.trunc(current / place) % 10;
    if (digit !== previous) {
      term = term * 100 + length * 10 + previous;
      previous = digit;
      length = 0;
    }
    length++;
    place = Math.trunc(place / 10);
  }
  current = term * 100 + length * 10 + previous;
  console.log(current);
}`,
  // Peel a complete run from the right and prepend the next pair of digits.
  python: `term = 1
print(term)
rounds = 7
while rounds > 0:
    rest = term
    term = 0
    position = 1
    while rest > 0:
        item = rest % 10
        digit = item
        pair = item
        while digit == item:
            pair = pair + 10
            rest = rest // 10
            digit = rest % 10
        group = pair * position
        term = term + group
        if rest > 0:
            position = position * 100
    print(term)
    rounds = rounds - 1`,
};

// Independent expectations enumerate nonadjacent subsets in numeric order.
const representations = [];
for (let bits = 0; representations.length < 42; bits++) {
  const pattern = bits.toString(2);
  if (!pattern.includes('11')) {
    representations.push(representations.length / 2, Number(pattern));
  }
}
export const zeckendorf = {
  pageid: 8982,
  revision: 420105,
  expected: representations,
  // Find the greatest term, then walk backwards by subtraction.
  js: `for (let n = 0; n <= 20; n++) {
  let value = n;
  let high = 2;
  let low = 1;
  while (high <= value) {
    let next = high + low;
    low = high;
    high = next;
  }
  let bits = 0;
  while (high > 1) {
    bits *= 10;
    if (value >= low) {
      value -= low;
      bits++;
    }
    let previous = high - low;
    high = low;
    low = previous;
  }
  console.log(n);
  console.log(bits);
}`,
  // Remove one term per pass. Recompute its Fibonacci and decimal positions.
  python: `number = 0
while number <= 20:
    rest = number
    answer = 0
    while rest > 0:
        place = 1
        weight = 1
        after = 2
        while after <= rest:
            total = weight + after
            weight = after
            after = total
            place = place * 10
        rest = rest - weight
        answer = answer + place
    print(number)
    print(answer)
    number = number + 1`,
};
