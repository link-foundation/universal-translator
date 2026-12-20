// An operator can reverse its operands. This leaves two distinct
// binary tree shapes. Codes 216..431 pair the last two leaves first.
export const solveTwentyFour = {
  pageid: 2735,
  revision: 417090,
  expected: [2559, 2559, 1, 1736, 1736, 10],
  js: `let seed = 190;
for (let hand = 0; hand < 2; hand++) {
  let digits = 0;
  for (let i = 0; i < 4; i++) {
    seed = (seed * 25173 + 13849) % 65536;
    digits = digits * 10 + Math.trunc(seed * 9 / 65536) + 1;
  }
  console.log(digits);
  let count = 0;
  let found = 0;
  while (count < 24) {
    let a = Math.trunc(digits / 1000);
    let b = Math.trunc(digits / 100) % 10;
    let c = Math.trunc(digits / 10) % 10;
    let d = digits % 10;
    let code = 0;
    while (code < 432) {
      let ops = code;
      let p = a;
      let q = 1;
      let left = 0;
      let base = 1;
      for (let stage = 0; stage < 3; stage++) {
        let u = b;
        let v = 1;
        if (stage === 1) {
          u = c;
          if (code > 215) {
            left = p;
            base = q;
            p = c;
            q = 1;
            u = d;
          }
        }
        if (stage === 2) {
          u = d;
          if (code > 215) {
            u = p;
            v = q;
            p = left;
            q = base;
          }
        }
        let op = ops % 6;
        ops = Math.trunc(ops / 6);
        let x = p * v;
        let y = q * u;
        let top = x + y;
        let bot = q * v;
        if (op === 1) { top = p * u; }
        if (op === 2) { top = x - y; }
        if (op === 3) { top = x; bot = y; }
        if (op === 4) { top = y - x; }
        if (op === 5) { top = y; bot = x; }
        p = top;
        q = bot;
        if (q === 0) { stage = 3; }
      }
      if (q !== 0) {
        if (p === 24 * q) {
          console.log(digits);
          console.log(code);
          found = 1;
          count = 24;
          code = 432;
        }
      }
      code++;
    }
    count++;
    digits = a * 1000 + b * 100 + d * 10 + c;
    if (count % 2 === 0) {
      digits = a * 1000 + c * 100 + b * 10 + d;
      if (count % 6 === 0) {
        digits = d * 1000 + a * 100 + c * 10 + b;
      }
    }
  }
  if (found === 0) { console.log(0); }
}`,
  python: `hands = 17362559
while hands > 0:
    digits = hands % 10000
    hands = hands // 10000
    print(digits)
    count = 0
    while count < 24:
        code = 0
        while code < 432:
            ops = code
            p = digits // 1000
            q = 1
            rest = digits % 1000
            left = 0
            base = 1
            stage = 0
            while stage < 3:
                u = rest // 100
                temp = rest % 100
                rest = temp * 10
                v = 1
                if code > 215:
                    if stage == 1:
                        left = p
                        base = q
                        p = u
                        q = 1
                        u = digits % 10
                    if stage == 2:
                        u = p
                        v = q
                        p = left
                        q = base
                op = ops % 6
                ops = ops // 6
                x = p * v
                y = q * u
                top = x + y
                basepair = q * v
                if op == 1:
                    top = p * u
                if op == 2:
                    top = x - y
                if op == 3:
                    top = x
                    basepair = y
                if op == 4:
                    top = y - x
                if op == 5:
                    top = y
                    basepair = x
                p = top
                q = basepair
                if q == 0:
                    stage = 3
                stage = stage + 1
            if q != 0:
                goal = q * 24
                if p == goal:
                    print(digits)
                    print(code)
                    count = 24
                    code = 432
            code = code + 1
        count = count + 1
        width = 100
        step = 2
        test = 0
        while test == 0:
            turnrest = digits % width
            turnp = digits - turnrest
            turnu = turnrest // 10
            turnv = turnrest % 10
            turntemp = width // 10
            turnx = turntemp * turnv
            turny = turnp + turnx
            digits = turny + turnu
            test = count % step
            if width == 10000:
                test = 1
            step = 6
            width = width * 10
    if count == 24:
        turncode = 0
        print(turncode)
`,
};
