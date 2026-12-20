// Check complementary rotations by enumerating sets, then visiting
// their connected components from the upper-left cell.
function count(width, height) {
  const n = width * height;
  let result = 0;
  for (let code = 1; code < 2 ** (n / 2); code += 2) {
    const half = new Set();
    for (let i = 0; i < n / 2; i++) {
      half.add((code >> i) & 1 ? i : n - 1 - i);
    }
    const seen = new Set([0]);
    for (const p of seen) {
      for (const q of half) {
        if (
          Math.abs((p % width) - (q % width)) +
            Math.abs(Math.floor(p / width) - Math.floor(q / width)) ===
          1
        ) {
          seen.add(q);
        }
      }
    }
    if (seen.size === half.size) {
      result++;
    }
  }
  return result;
}

export const cuts = {
  pageid: 7905,
  revision: 417222,
  expected: [count(2, 2), count(4, 3)],
  js: `for (let width = 2; width <= 4; width += 2) {
  let total = 4;
  let stride = 4;
  if (width === 4) {
    total = 64;
    stride = 16;
  }
  let count = 0;
  for (let code = 1; code < total; code += 2) {
    let board = code;
    let place = total;
    let cursor = total;
    while (cursor > 1) {
      cursor = Math.trunc(cursor / 2);
      if (Math.trunc(code / cursor) % 2 === 0) {
        board += place;
      }
      place *= 2;
    }
    let previous = 0;
    let seen = 1;
    while (previous !== seen) {
      previous = seen;
      let column = 1;
      let bit = 2;
      while (bit < place) {
        if (Math.trunc(board / bit) % 2 === 1) {
          if (Math.trunc(seen / bit) % 2 === 0) {
            let links = Math.trunc(seen * stride / bit) % 2 + Math.trunc(seen / (bit * stride)) % 2;
            if (column > 0) {
              links += Math.trunc(seen * 2 / bit) % 2;
            }
            if (column < width - 1) {
              links += Math.trunc(seen / (bit * 2)) % 2;
            }
            if (links > 0) {
              seen += bit;
            }
          }
        }
        bit *= 2;
        column = (column + 1) % width;
      }
    }
    if (seen === board) {
      count++;
    }
  }
  console.log(count);
}`,
  python: `width = 2
while width <= 4:
    stride = 4
    limit = 4
    if width == 4:
        stride = 16
        limit = 64
    ways = 0
    code = 1
    while code < limit:
        bits = code
        tail = 0
        j = 1
        while j < limit:
            odd = bits % 2
            double = tail * 2
            next = double + 1
            tail = next - odd
            bits = bits // 2
            j = j * 2
        upper = tail * limit
        mask = upper + code
        rest = mask - 1
        visited = 1
        changed = 1
        while changed > 0:
            changed = 0
            scan = visited
            power = 1
            col = 0
            while scan > 0:
                flag = scan % 2
                if flag == 1:
                    side = 0
                    while side < 4:
                        adj = 0
                        if side == 0:
                            adj = power * stride
                        if side == 1:
                            adj = power // stride
                        if side == 2:
                            if col > 0:
                                adj = power // 2
                        if side == 3:
                            edge = width - 1
                            if col < edge:
                                adj = power * 2
                        if adj > 0:
                            part = rest // adj
                            active = part % 2
                            if active == 1:
                                rest = rest - adj
                                visited = visited + adj
                                changed = 1
                        side = side + 1
                scan = scan // 2
                power = power * 2
                step = col + 1
                col = step % width
        if rest == 0:
            ways = ways + 1
        code = code + 2
    print(ways)
    width = width + 2`,
};
