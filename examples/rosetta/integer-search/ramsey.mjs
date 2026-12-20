// Join vertices at circular distances 1, 2, 4 and 8. Translating one
// vertex to zero preserves all six pair colors of any four vertices.
const colors = Array.from({ length: 16 }, (_, i) =>
  Number([1, 2, 4, 8].includes(Math.min(i + 1, 16 - i)))
);
export const ramsey = {
  pageid: 8329,
  revision: 419244,
  expected: [...colors, 0],
  js: `let bad = 0;
for (let a = 1; a < 17; a++) {
  const fourth = a * a * a * a % 17;
  const first = Math.trunc((17 - fourth * fourth % 17) / 16);
  console.log(first);
  for (let b = a + 1; b < 16; b++) {
    for (let c = b + 1; c < 17; c++) {
      let matched = 1;
      for (let index = 1; index < 6; index++) {
        if (matched === index) {
          let d = b;
          if (index === 2) {
            d = b - a;
          }
          if (index === 3) {
            d = c;
          }
          if (index === 4) {
            d = c - a;
          }
          if (index === 5) {
            d = c - b;
          }
          const power = d * d * d * d % 17;
          const color = Math.trunc((17 - power * power % 17) / 16);
          if (color === first) {
            matched++;
          }
        }
      }
      if (matched === 6) {
        bad = 1;
      }
    }
  }
}
console.log(bad);`,
  // The two color classes consist of the orbits of 1 and 3 under
  // doubling modulo 17. Thus every pair can be sent to (0,1) or
  // (0,3) by color-preserving translation and repeated doubling.
  python: `mask = 0
weight = 1
distance = 1
while distance < 17:
    folded = distance
    if folded > 8:
        folded = 17 - folded
    bit = 0
    if folded == 1:
        bit = 1
    if folded == 2:
        bit = 1
    if folded == 4:
        bit = 1
    if folded == 8:
        bit = 1
    print(bit)
    contribution = bit * weight
    mask = mask + contribution
    weight = weight * 2
    distance = distance + 1
bad = 0
base = 1
while base < 4:
    target = 1
    if base == 3:
        target = 0
    x = 1
    while x < 17:
        if x != base:
            y = x + 1
            while y < 17:
                if y != base:
                    agree = 0
                    test = 0
                    while test < 5:
                        d = x
                        if test == 1:
                            d = y
                        if test == 2:
                            d = y - x
                        if test == 3:
                            d = x - base
                        if test == 4:
                            d = y - base
                        if d < 0:
                            d = 0 - d
                        word = mask
                        while d > 1:
                            word = word // 2
                            d = d - 1
                        color = word % 2
                        if color == target:
                            agree = agree + 1
                        test = test + 1
                        if color != target:
                            test = 5
                    if agree == 5:
                        bad = 1
                y = y + 1
        x = x + 1
    base = base + 2
print(bad)`,
};
