// Distinct positive bases ordered a < b < c < d < y. For fixed y,d,c
// the sum of two fifth powers is strictly increasing in either index.
export const eulerPowers = {
  pageid: 10577,
  revision: 417280,
  name: 'powers',
  inputs: [[5], [144], [250]],
  expected: ['none', 'none', '27 84 110 133 144'],
  javascript: `function powers(limit) {
  const fifth = new Array(limit).fill(0);
  for (let k = 1; k < limit; k++) {
    fifth[k] = k*k*k*k*k;
  }
  for (let y = 5; y < limit; y++) {
    for (let d = y-1; 4*fifth[d] > fifth[y]; d--) {
      const left = fifth[y]-fifth[d];
      for (let c = d-1; 3*fifth[c] > left; c--) {
        let a = 1;
        let b = c-1;
        const goal = left-fifth[c];
        while (a < b) {
          const sum = fifth[a]+fifth[b];
          if (sum === goal) return \`\${a} \${b} \${c} \${d} \${y}\`;
          if (sum < goal) {
            a++;
          } else {
            b--;
          }
        }
      }
    }
  }
  return "none";
}`,
  python: `def powers(limit):
    table = [0] * limit
    for i in range(1, limit):
        square = i*i
        table[i] = square*square*i
    for total in range(5, limit):
        top = total-1
        while top >= 4 and table[top]*4 > table[total]:
            rest = table[total]-table[top]
            mid = top-1
            while mid >= 3 and table[mid]*3 > rest:
                lo = 1
                hi = mid-1
                while lo < hi:
                    got = table[lo]+table[hi]+table[mid]
                    if got > rest:
                        hi -= 1
                    elif got < rest:
                        lo += 1
                    else:
                        return f"{lo} {hi} {mid} {top} {total}"
                mid -= 1
            top -= 1
    return "none"`,
  go: `func powers(limit int) string {
    p := make([]int, limit)
    for i := 1; i < limit; i++ {
        p[i] = i*i*i*i*i
    }
    for y := 5; y < limit; y++ {
        for d := y-1; d >= 4; d-- {
            wanted := p[y]-p[d]
            if wanted >= 3*p[d] { break }
            for c := d-1; c > 2; c-- {
                pair := wanted-p[c]
                if pair >= 2*p[c] { break }
                small := 1
                large := c-1
                for small < large {
                    rem := pair-p[large]
                    if p[small] == rem {
                        return fmt.Sprintf("%v %v %v %v %v", small, large, c, d, y)
                    }
                    if p[small] > rem {
                        large--
                    } else {
                        small++
                    }
                }
            }
        }
    }
    return "none"
}`,
  rust: `fn powers(limit: i64) -> String {
    let mut fifth = vec![0; limit as usize];
    for k in 1..limit {
        fifth[k as usize] = k*k*k*k*k;
    }
    for y in 5..limit {
        let target = fifth[y as usize];
        let mut d = y-1;
        while d >= 4 && 4*fifth[d as usize] > target {
            let triple = target - fifth[d as usize];
            let mut c = d-1;
            while c >= 3 && 3*fifth[c as usize] > triple {
                let pair = triple - fifth[c as usize];
                let mut a = 1;
                let mut b = c-1;
                while a < b {
                    let sum = fifth[a as usize]+fifth[b as usize];
                    if sum < pair {
                        a += 1;
                    } else if sum > pair {
                        b -= 1;
                    } else {
                        return format!("{} {} {} {} {}", a,b,c,d,y);
                    }
                }
                c -= 1;
            }
            d -= 1;
        }
    }
    return String::from("none");
}`,
};
