// Countdown's sample draw is 3, 6, 25, 50, 75, 100. Try every assignment
// to ((a + b) * (c * d) - e) / f. Report a+b, c, d, e, f and the result.
// Picking four cards fixes the two addends. The multipliers are unordered.
export const countdown = {
  pageid: 18219,
  revision: 415733,
  expected: [106, 3, 75, 50, 25, 952],
  // Unrank an ordered selection without replacement. Each decimal digit of
  // deck identifies one available card, and each draw deletes that digit.
  js: `let goal = 952;
let trial = 0;
while (trial < 360) {
  let deck = 654321;
  let rank = trial;
  let total = 3 + 6 + 25 + 50 + 75 + 100;
  let c = 0;
  let d = 0;
  let e = 0;
  let f = 0;
  for (let size = 6; size > 2; size--) {
    let slot = rank % size;
    rank = Math.trunc(rank / size);
    let place = 1;
    for (let i = 0; i < slot; i++) { place *= 10; }
    let top = Math.trunc(deck / place);
    deck = Math.trunc(top / 10) * place + deck % place;
    let digit = top % 10;
    let card = digit * 3;
    if (digit > 2) { card = (digit - 2) * 25; }
    total -= card;
    if (size === 6) { c = card; }
    if (size === 5) { d = card; }
    if (size === 4) { e = card; }
    if (size === 3) { f = card; }
  }
  if (c < d) {
    let numerator = total * (c * d) - e;
    if (numerator > 0) {
      if (numerator % f === 0) {
        let answer = Math.trunc(numerator / f);
        if (answer === goal) {
          console.log(total);
          console.log(c);
          console.log(d);
          console.log(e);
          console.log(f);
          console.log(answer);
          trial = 360;
        }
      }
    }
  }
  trial++;
}`,
  // Independently enumerate base-six tuples, rejecting repeated positions.
  // Work back from the target, so no inexact division can be accepted.
  python: `goal = 952
trial = 0
while trial < 1296:
    rest = trial
    c = 0
    d = 0
    e = 0
    f = 0
    used = 0
    draws = 0
    while draws < 4:
        slot = rest % 6
        rest = rest // 6
        flag = 1
        step = 0
        while step < slot:
            flag = flag * 2
            step = step + 1
        seen = used // flag
        seen = seen % 2
        if seen == 1:
            draws = 4
        used = used + flag
        card = slot + 1
        card = card * 3
        if slot > 1:
            card = slot - 1
            card = card * 25
        if draws == 0:
            f = card
        if draws == 1:
            e = card
        if draws == 2:
            d = card
        if draws == 3:
            c = card
        draws = draws + 1
    if draws == 4:
        if c < d:
            needed = goal * f
            needed = needed + e
            total = 259 - f
            total = total - e
            total = total - d
            total = total - c
            product = c * d
            product = product * total
            if product == needed:
                print(total)
                print(c)
                print(d)
                print(e)
                print(f)
                print(goal)
                trial = 1296
    trial = trial + 1`,
};
