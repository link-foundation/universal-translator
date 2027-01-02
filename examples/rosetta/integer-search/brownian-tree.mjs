// Draw independent walkers until each hits an occupied pixel. The oracle
// uses an explicit set. The portable programs use four 25-bit bitmap words.
function aggregate() {
  const cells = new Set([55]);
  let seed = 123;
  function draw(bound) {
    seed = (25173 * seed + 13849) % 65536;
    return Math.floor((seed / 65536) * bound);
  }
  while (cells.size < 32) {
    const start = draw(100);
    if (cells.has(start)) {
      continue;
    }
    let x = start % 10;
    let y = Math.floor(start / 10);
    for (;;) {
      const [dx, dy] = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ][draw(4)];
      const u = x + dx;
      const v = y + dy;
      if (u < 0 || u >= 10 || v < 0 || v >= 10) {
        continue;
      }
      if (cells.has(v * 10 + u)) {
        cells.add(y * 10 + x);
        break;
      }
      x = u;
      y = v;
    }
  }
  return [...cells];
}
export const brownianTree = {
  pageid: 4764,
  revision: 419995,
  expected: aggregate(),
  js: `let seed = 123;
let a = 0;
let b = 0;
let c = 32;
let d = 0;
let site = 55;
console.log(site);
let count = 1;
let launch = 1;
while (count < 32) {
  seed = (25173 * seed + 13849) % 65536;
  let next = site;
  if (launch === 1) {
    next = Math.trunc(seed * 100 / 65536);
  }
  if (launch === 0) {
    const direction = Math.trunc(seed / 16384);
    if (direction === 0) {
      if (site % 10 > 0) { next--; }
    }
    if (direction === 1) {
      if (site % 10 < 9) { next++; }
    }
    if (direction === 2) {
      if (site >= 10) { next -= 10; }
    }
    if (direction === 3) {
      if (site < 90) { next += 10; }
    }
  }
  let word = a;
  if (next >= 25) { word = b; }
  if (next >= 50) { word = c; }
  if (next >= 75) { word = d; }
  let factor = 1;
  for (let bit = 0; bit < next % 25; bit++) { factor *= 2; }
  const occupied = Math.trunc(word / factor) % 2;
  if (occupied === 0) {
    site = next;
    launch = 0;
  }
  if (occupied === 1) {
    if (launch === 0) {
      console.log(site);
      count++;
      launch = 1;
      let mask = 1;
      for (let j = 0; j < site % 25; j++) { mask *= 2; }
      const block = Math.trunc(site / 25);
      if (block === 0) { a += mask; }
      if (block === 1) { b += mask; }
      if (block === 2) { c += mask; }
      if (block === 3) { d += mask; }
    }
  }
}`,
  // Cache the previous cell's block and mask for the next collision.
  python: `seed = 123
first = 0
second = 0
third = 32
fourth = 0
cell = 55
print(cell)
remaining = 31
moving = 0
group = 0
mark = 0
while remaining > 0:
    seed = seed * 25173
    seed = seed + 13849
    seed = seed % 65536
    probe = cell
    if moving == 0:
        probe = seed * 25
        probe = probe // 16384
    if moving == 1:
        col = cell % 10
        row = cell // 10
        if seed < 16384:
            if col > 0:
                col = col - 1
        if seed > 16383:
            if seed < 32768:
                if col < 9:
                    col = col + 1
        if seed > 32767:
            if seed < 49152:
                if row > 0:
                    row = row - 1
        if seed > 49151:
            if row < 9:
                row = row + 1
        probe = row * 10
        probe = probe + col
    block = probe // 25
    bits = first
    if block == 1:
        bits = second
    if block == 2:
        bits = third
    if block == 3:
        bits = fourth
    shift = probe % 25
    power = 1
    while shift > 0:
        power = power + power
        shift = shift - 1
    window = bits // power
    hit = window % 2
    if hit == 1:
        if moving == 1:
            if group == 0:
                first = first + mark
            if group == 1:
                second = second + mark
            if group == 2:
                third = third + mark
            if group == 3:
                fourth = fourth + mark
            print(cell)
            remaining = remaining - 1
            moving = 0
    if hit == 0:
        group = block
        mark = power
        cell = probe
        moving = 1`,
};
