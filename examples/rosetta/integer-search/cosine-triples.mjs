// Check each side multiset once. For 60°, the opposite side lies
// between the two adjacent sides. For 90° and 120° it is the largest.
function solve(angle) {
  const triples = [];
  for (let x = 1; x <= 13; x++) {
    for (let y = x; y <= 13; y++) {
      for (let z = y; z <= 13; z++) {
        const [a, b, c] = angle === 60 ? [x, z, y] : [x, y, z];
        const cosine = (a * a + b * b - c * c) / (2 * a * b);
        if (Math.abs(Math.cos((angle * Math.PI) / 180) - cosine) < 1e-10) {
          triples.push([a, b, c]);
        }
      }
    }
  }
  triples.sort(([a, b], [x, y]) => a - x || b - y);
  return [angle, ...triples.flat(), triples.length];
}
export const cosineTriples = {
  pageid: 12086,
  revision: 418464,
  expected: [60, 90, 120].flatMap(solve),
  js: `for (let angle = 60; angle <= 120; angle += 30) {
  console.log(angle);
  const factor = Math.trunc((angle - 90) / 30);
  let count = 0;
  for (let a = 1; a <= 13; a++) {
    for (let b = a; b <= 13; b++) {
      const square = a * a + b * b + factor * a * b;
      let c = b;
      if (factor < 0) {
        c = a;
      }
      while (c * c < square) {
        c++;
      }
      if (c <= 13 && c * c === square) {
        console.log(a);
        console.log(b);
        console.log(c);
        count++;
      }
    }
  }
  console.log(count);
}`,
  // The target square increases strictly with b for each fixed a.
  // Advance through candidate squares by successive odd increments.
  python: `angle = 60
while angle <= 120:
    print(angle)
    count = 0
    a = 1
    while a <= 13:
        aa = a * a
        b = a
        c = a
        current = aa
        while b <= 13:
            bb = b * b
            target = aa + bb
            ab = a * b
            if angle == 60:
                target = target - ab
            if angle == 120:
                target = target + ab
            while current < target:
                change = c + c
                change = change + 1
                current = current + change
                c = c + 1
            if c <= 13:
                if current == target:
                    print(a)
                    print(b)
                    print(c)
                    count = count + 1
            b = b + 1
        a = a + 1
    print(count)
    angle = angle + 30`,
};
