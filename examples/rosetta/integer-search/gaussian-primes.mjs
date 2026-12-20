import { table } from '../priority/odd-sieve.mjs';

// Enumerate one octant, including both boundaries. Axis points have
// square norm and need the distinct rational-prime test.
function octant(radius) {
  const { isPrime } = table(radius * radius + 1);
  const pairs = [];
  for (let a = 1; a <= radius; a++) {
    if (a % 4 === 3 && isPrime(a)) {
      pairs.push(a, 0);
    }
    for (let b = 1; b <= a; b++) {
      const norm = a * a + b * b;
      if (norm <= radius * radius && isPrime(norm)) {
        pairs.push(a, b);
      }
    }
  }
  return pairs;
}

export const gaussianPrimes = {
  pageid: 14374,
  revision: 418459,
  plot: { kind: 'gaussian' },
  expected: octant(50),
  js: `for (let a = 1; a <= 50; a++) {
  for (let b = 0; b <= a; b++) {
    let candidate = a * a + b * b;
    if (b === 0) {
      candidate = 0;
      if (a % 4 === 3) { candidate = a; }
    }
    if (candidate > 1 && candidate <= 2500) {
      let divisor = 2;
      while (divisor * divisor <= candidate && candidate % divisor !== 0) {
        divisor++;
      }
      if (divisor * divisor > candidate) {
        console.log(a);
        console.log(b);
      }
    }
  }
}`,
  python: `realpart = 1
while realpart <= 50:
    basevalue = realpart * realpart
    imaginary = 0
    while imaginary <= realpart:
        square = imaginary * imaginary
        total = basevalue + square
        if imaginary == 0:
            total = 1
            rest = realpart % 4
            if rest == 3:
                total = realpart
        if total <= 2500:
            trial = 2
            bound = trial * trial
            while bound <= total:
                rest = total % trial
                if rest == 0:
                    total = 1
                trial = trial + 1
                bound = trial * trial
            if total > 1:
                print(realpart)
                print(imaginary)
        imaginary = imaginary + 1
    realpart = realpart + 1`,
};

export function gaussianPoints(values) {
  const points = [];
  for (let i = 0; i < values.length; i += 2) {
    const a = values[i];
    const b = values[i + 1];
    if (!(a >= b && b >= 0 && a > 0 && a * a + b * b <= 2500)) {
      throw new Error('Expected a point in the first octant within radius 50');
    }
    // Include a reflected representative only off the axes and diagonals.
    for (let [x, y] of a === b || b === 0
      ? [[a, b]]
      : [
          [a, b],
          [b, a],
        ]) {
      for (let rotation = 0; rotation < 4; rotation++) {
        points.push([x, y]);
        [x, y] = [-y, x];
      }
    }
  }
  return points;
}

export function gaussianSvg(values) {
  const points = gaussianPoints(values);
  const close = points.filter(([x, y]) => x * x + y * y < 100);
  const labels = close.map(([x, y]) => `(${x}, ${y})`);
  const dots = points.map(([x, y]) => {
    const color = x * x + y * y < 100 ? '#c34a19' : '#135174';
    return `<circle cx="${x}" cy="${-y}" r=".32" fill="${color}"/>`;
  });
  const ticks = [];
  for (let t = -50; t <= 50; t += 10) {
    ticks.push(`<path d="M${t} -50v100 M-50 ${t}h100"/>`);
    ticks.push(
      `<text x="${t}" y="53">${t}</text><text x="-54" y="${1 - t}">${t}</text>`
    );
  }
  return {
    box: '-60 -60 120 120',
    body: `<title>Gaussian primes within radius 50</title>
<desc>Points with norm below 100 in (real, imaginary) coordinates — ${labels.join(', ')}</desc>
<rect x="-60" y="-60" width="120" height="120" fill="#fcfbf7"/>
<g font-family="sans-serif" fill="#294556" font-size="2.1" text-anchor="middle">
<style>path {stroke:#dbe4e6; stroke-width:.12}</style>
${ticks.join('\n')}
<text x="0" y="-55" font-size="3.3" font-weight="bold">Gaussian primes</text>
<text x="-44" y="-52">Imaginary ↑</text><text x="45" y="57">Real →</text>
<text x="0" y="57" fill="#b13d0e">${close.length} with norm below 100</text>
</g>
<path d="M-50 0H50 M0 -50V50" style="stroke:#8399a2;stroke-width:.2"/>
${dots.join('\n')}`,
  };
}
