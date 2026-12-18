// Build Bernoulli rows by adding adjacent parents. The two programs
// independently sum binomial coefficients in row-major order.
function triangle() {
  let row = [1];
  const result = [...row];
  for (let n = 1; n < 15; n++) {
    row = [...row.map((x, i) => x + (row[i - 1] ?? 0)), 2 ** n];
    result.push(...row);
  }
  return result;
}

const bernoulli = {
  pageid: 21575,
  revision: 420405,
  expected: triangle(),
  js: `for (let n = 0; n < 15; n++) {
  for (let k = 0; k <= n; k++) {
    let tally = 1;
    for (let p = 1; p <= k; p++) {
      let choose = 1;
      for (let j = 1; j <= p; j++) {
        choose = Math.trunc(choose * (n - j + 1) / j);
      }
      tally += choose;
    }
    console.log(tally);
  }
}`,
  python: `n = 0
while n < 15:
    term = 1
    total = 1
    print(total)
    k = 0
    while k < n:
        factor = n - k
        term = term * factor
        k = k + 1
        term = term // k
        total = total + term
        print(total)
    n = n + 1`,
};

const disarium = {
  pageid: 14144,
  revision: 419783,
  expected: Array.from({ length: 2500 }, (_, i) => i).filter(
    (n) =>
      [...String(n)].reduce(
        (acc, digit, i) => acc + Number(digit) ** (i + 1),
        0
      ) === n
  ),
  // Visit digits from the left with an explicit decimal place.
  js: `let n = 0;
let hits = 0;
let scale = 1;
while (hits < 18) {
  if (n === scale * 10) {
    scale *= 10;
  }
  let place = scale;
  let rank = 1;
  let total = 0;
  while (place > 0) {
    const digit = Math.trunc(n / place) % 10;
    let term = 1;
    for (let i = 0; i < rank; i++) {
      term *= digit;
    }
    total += term;
    rank++;
    place = Math.trunc(place / 10);
  }
  if (total === n) {
    console.log(n);
    hits++;
  }
  n++;
}`,
  // Strip digits from the right, tracking the width of the candidates.
  python: `n = 0
hits = 0
width = 1
bound = 10
while hits < 18:
    if n == bound:
        width = width + 1
        bound = bound * 10
    rest = n
    pos = width
    total = 0
    while rest > 0:
        digit = rest % 10
        term = digit
        k = 1
        while k < pos:
            term = term * digit
            k = k + 1
        total = total + term
        pos = pos - 1
        rest = rest // 10
    if n == total:
        print(n)
        hits = hits + 1
    n = n + 1`,
};

const inputs = [0, 9, 12, 21, 12453, 738440, 45072010, 95322020];

// Enumerate permutations independently of the two pivot searches.
function successor(n) {
  let best = Infinity;
  function visit(prefix, digits) {
    if (!digits.length && prefix > n) {
      best = Math.min(prefix, best);
    }
    for (let i = 0; i < digits.length; i++) {
      visit(
        prefix * 10 + Number(digits[i]),
        digits.slice(0, i) + digits.slice(i + 1)
      );
    }
  }
  visit(0, String(n));
  return Number.isFinite(best) ? best : 0;
}

const permutation = {
  pageid: 12740,
  revision: 417483,
  expected: inputs.map(successor),
  // Swap the pivot with the rightmost larger digit, then reverse the suffix.
  js: `for (let i = 0; i < ${inputs.length}; i++) {
  let n = 0;
${inputs
  .map(
    (value, i) => `  if (i === ${i}) {
    n = ${value};
  }`
  )
  .join('\n')}
  let place = 10;
  let result = 0;
  while (place <= n && result === 0) {
    const left = Math.trunc(n / place);
    const pivot = left % 10;
    const tail = n % place;
    if (pivot < Math.trunc(tail / Math.trunc(place / 10))) {
      let factor = 1;
      while (Math.trunc(tail / factor) % 10 <= pivot) {
        factor *= 10;
      }
      const next = Math.trunc(tail / factor) % 10;
      result = left + next - pivot;
      let rest = tail - (next - pivot) * factor;
      for (let j = 1; j < place; j *= 10) {
        result = result * 10 + rest % 10;
        rest = Math.trunc(rest / 10);
      }
    }
    place *= 10;
  }
  console.log(result);
}`,
  // Accumulate the reversed suffix while scanning. Rebuild the suffix
  // in ascending digit order from its multiplicities after substitution.
  python: `i = 0
while i < ${inputs.length}:
    n = 0
${inputs
  .map(
    (value, i) => `    if i == ${i}:
        n = ${value}`
  )
  .join('\n')}
    last = n % 10
    tail = last
    scale = 10
    n = n // 10
    result = 0
    while n > 0:
        pivot = n % 10
        n = n // 10
        if pivot < last:
            rest = tail
            chosen = 10
            while rest > 0:
                digit = rest % 10
                if pivot < digit:
                    if digit < chosen:
                        chosen = digit
                rest = rest // 10
            result = n * 10
            result = result + chosen
            digit = 0
            while digit < 10:
                count = 0
                rest = tail
                factor = scale
                while factor > 1:
                    value = rest % 10
                    if digit == value:
                        count = count + 1
                    rest = rest // 10
                    factor = factor // 10
                if digit == pivot:
                    count = count + 1
                if digit == chosen:
                    count = count - 1
                while count > 0:
                    result = result * 10
                    result = result + digit
                    count = count - 1
                digit = digit + 1
            n = 0
        tail = tail * 10
        tail = tail + pivot
        scale = scale * 10
        last = pivot
    print(result)
    i = i + 1`,
};

export const positions = [bernoulli, disarium, permutation];
