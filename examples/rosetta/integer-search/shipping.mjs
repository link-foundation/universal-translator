// Independent oracle: each allocation to supplier A determines the
// complementary allocation to B. Compare all feasible integral loads.
function optimal() {
  let best = Infinity,
    answer;
  for (let a = 0; a <= 20; a++) {
    for (let b = 0; b <= 25 - a; b++) {
      const c = 25 - a - b;
      if (c <= 10) {
        const load = [a, b, c, 20 - a, 30 - b, 10 - c];
        const cost = load.reduce(
          (sum, n, i) => sum + n * [3, 5, 7, 3, 2, 5][i],
          0
        );
        if (cost < best) {
          best = cost;
          answer = [...load, cost];
        }
      }
    }
  }
  return answer;
}

export const shipping = {
  pageid: 9591,
  revision: 420945,
  expected: optimal(),
  js: `let supply = 25;
let demand = 103020;
let fees = 753;
let other = 523;
let factor = 1;
let loads = 0;
for (let column = 0; column < 3; column++) {
  let qty = Math.trunc(demand / factor) % 100;
  if (qty > supply) { qty = supply; }
  loads += qty * factor;
  supply -= qty;
  factor *= 100;
}
let active = 1;
while (active === 1) {
  active = 0;
  let potential = 0 - 20;
  let cheapest = 20;
  let donor = 0;
  let recipient = 0;
  let available = 0;
  let room = 0;
  let unit = 1;
  let base = 1;
  for (let j = 0; j < 3; j++) {
    let north = Math.trunc(loads / unit) % 100;
    let south = Math.trunc(demand / unit) % 100 - north;
    let price = Math.trunc(other / base) % 10;
    let diff = Math.trunc(fees / base) % 10 - price;
    if (north > 0) {
      if (diff > potential) {
        potential = diff;
        donor = unit;
        available = north;
      }
    }
    if (south > 0) {
      if (diff < cheapest) {
        cheapest = diff;
        recipient = unit;
        room = south;
      }
    }
    unit *= 100;
    base *= 10;
  }
  let reduced = cheapest - potential;
  if (reduced < 0) {
    if (room < available) { available = room; }
    loads += available * (recipient - donor);
    active = 1;
  }
}
let a = loads % 100;
let b = Math.trunc(loads / 100) % 100;
let c = Math.trunc(loads / 10000);
let d = 20 - a;
let e = 30 - b;
let f = 10 - c;
let cost = 3 * a + 5 * b + 7 * c + 3 * d + 2 * e + 5 * f;
console.log(a);
console.log(b);
console.log(c);
console.log(d);
console.log(e);
console.log(f);
console.log(cost);`,
  python: `remaining = 25
best = 10000
a = 0
b = 0
c = 0
x = 0
while x <= 20:
    z = 0
    while z <= 10:
        balance = remaining - x
        y = balance - z
        if 0 <= y:
            if y <= 30:
                delta = y * 3
                extra = z * 2
                base = 170 + delta
                score = base + extra
                if score < best:
                    best = score
                    a = x
                    b = y
                    c = z
        z = z + 1
    x = x + 1
d = 20 - a
e = 30 - b
f = 10 - c
print(a)
print(b)
print(c)
print(d)
print(e)
print(f)
print(best)`,
};
