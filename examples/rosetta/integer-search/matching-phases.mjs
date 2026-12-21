// Bipartite adjacency rows 110, 100, 011. The second phase needs
// the entire alternating path from u2 through u1 and u3 to v3.
export const matchingPhases = {
  pageid: 21052,
  revision: 417372,
  expected: [3, 2, 1, 3],
  js: `let owners = 0;
let size = 0;
let phase = 1;
while (phase > 0) {
  let frontier = 0;
  let previous = 0;
  for (let u = 3; u > 0; u--) {
    let count = 0;
    let scan = owners;
    while (scan > 0) {
      if (scan % 10 === u) {
        count++;
      }
      scan = Math.trunc(scan / 10);
    }
    if (count === 0) {
      frontier = 10 * frontier + u;
    }
  }
  let ends = 0;
  while (frontier > 0) {
    let next = 0;
    while (frontier > 0) {
      const row = frontier % 10;
      frontier = Math.trunc(frontier / 10);
      let edges = 11;
      if (row === 2) {
        edges = 1;
      }
      if (row === 3) {
        edges = 110;
      }
      let place = 1;
      while (edges > 0) {
        if (edges % 10 === 1) {
          if (Math.trunc(previous / place) % 10 === 0) {
            previous += row * place;
            const mate = Math.trunc(owners / place) % 10;
            if (mate > 0) {
              next = next * 10 + mate;
            }
            if (mate === 0) {
              ends += place;
              edges = 0;
            }
          }
        }
        edges = Math.trunc(edges / 10);
        place *= 10;
      }
    }
    if (ends === 0) {
      frontier = next;
    }
  }
  phase = 0;
  let target = 1;
  while (ends > 0) {
    if (ends % 10 === 1) {
      size++;
      phase = 1;
      let slot = target;
      while (slot > 0) {
        const parent = Math.trunc(previous / slot) % 10;
        let old = 0;
        let position = 1;
        while (position <= 100) {
          if (Math.trunc(owners / position) % 10 === parent) {
            old = position;
          }
          position *= 10;
        }
        const current = Math.trunc(owners / slot) % 10;
        owners += (parent - current) * slot;
        slot = old;
      }
    }
    ends = Math.trunc(ends / 10);
    target *= 10;
  }
}
console.log(size);
for (let i = 0; i < 3; i++) {
  console.log(owners % 10);
  owners = Math.trunc(owners / 10);
}`,
  python: `best = 0
solution = 0
code = 0
while code < 64:
    a = code % 4
    rest = code // 4
    b = rest % 4
    c = rest // 4
    allowed = 1
    if a == 3:
        allowed = 0
    if b == 2:
        allowed = 0
    if c == 1:
        allowed = 0
    if c == 2:
        allowed = 0
    count = 0
    if a > 0:
        count = count + 1
        if a == b:
            allowed = 0
        if a == c:
            allowed = 0
    if b > 0:
        count = count + 1
        if b == c:
            allowed = 0
    if c > 0:
        count = count + 1
    if allowed == 1:
        if count > best:
            best = count
            solution = code
    code = code + 1
print(best)
i = 0
while i < 3:
    owner = solution % 4
    print(owner)
    solution = solution // 4
    i = i + 1`,
};
