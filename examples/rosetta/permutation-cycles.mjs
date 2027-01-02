// Rosetta Code 14235. Positions start at 1. A line says where a letter
// came from, while a cycle follows the letter to its destination.
export const week = [
  'HANDYCOILSERUPT',
  'SPOILUNDERYACHT',
  'DRAINSTYLEPOUCH',
  'DITCHSYRUPALONE',
  'SOAPYTHIRDUNCLE',
  'SHINEPARTYCLOUD',
  'RADIOLUNCHTYPES',
];

export function permutation(before, after) {
  const letters = [...before];
  return [...after].map((letter) => letters.indexOf(letter) + 1);
}

export function inverse(line) {
  const result = [];
  line.forEach((position, index) => {
    result[position - 1] = index + 1;
  });
  return result;
}

export function decompose(line) {
  const next = inverse(line);
  const seen = new Set();
  const cycles = [];
  for (let start = 1; start <= line.length; start++) {
    if (seen.has(start)) {
      continue;
    }
    const cycle = [];
    let position = start;
    do {
      cycle.push(position);
      seen.add(position);
      position = next[position - 1];
    } while (position !== start);
    if (cycle.length > 1) {
      cycles.push(cycle);
    }
  }
  return cycles;
}

export function fromCycles(cycles, size) {
  const line = Array.from({ length: size }, (_, i) => i + 1);
  for (const cycle of cycles) {
    let previous = cycle.at(-1);
    for (const position of cycle) {
      line[position - 1] = previous;
      previous = position;
    }
  }
  return line;
}

export function inverseCycles(cycles) {
  return cycles.map(([first, ...rest]) => [first, ...rest.reverse()]);
}

export function applyLine(text, line) {
  const letters = [...text];
  return line.map((position) => letters[position - 1]).join('');
}

export function applyCycles(text, cycles) {
  return applyLine(text, fromCycles(cycles, [...text].length));
}

export function compose(first, second, size) {
  const line = fromCycles(first, size);
  return decompose(
    fromCycles(second, size).map((position) => line[position - 1])
  );
}

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

export function order(cycles) {
  return cycles.reduce((n, { length }) => (n / gcd(n, length)) * length, 1);
}

export function signature(cycles) {
  return cycles.reduce(
    (sign, { length }) => (length % 2 === 0 ? -sign : sign),
    1
  );
}

export const moves = week.map((before, day) =>
  permutation(before, week[(day + 1) % week.length])
);

if (import.meta.main) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const format = (cycles) =>
    cycles.map((row) => `(${row.join(' ')})`).join(' ') || 'identity';
  const steps = moves.map(decompose);
  for (const [i, line] of moves.entries()) {
    const cycles = steps[i];
    console.log(days[i], '->', days[(i + 1) % 7], applyLine(week[i], line));
    console.log(
      line.join(' '),
      format(cycles),
      'order',
      order(cycles),
      'sign',
      signature(cycles)
    );
  }
  console.log(
    'Thu -> Wed',
    inverse(moves[2]).join(' '),
    format(inverseCycles(steps[2]))
  );
  const combined = compose(steps[2], steps[3], 15);
  console.log('Wed -> Fri', format(combined), applyCycles(week[2], combined));
  console.log(
    'Whole week',
    format(steps.reduce((a, b) => compose(a, b, 15), []))
  );
}
