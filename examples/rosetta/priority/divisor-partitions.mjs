// Proper divisors by multiples, then exact subset sums encoded by
// one bit per reachable value. For an equal partition one side omits n,
// so the proper divisors must reach half the sum of *all* divisors.
function oracle() {
  const factors = Array.from({ length: 20001 }, () => []);
  for (let d = 1; d * 2 < factors.length; d++) {
    for (let k = 2 * d; k < factors.length; k += d) {
      factors[k].push(d);
    }
  }
  const weird = [];
  const equal = [];
  for (let n = 2; n < factors.length; n++) {
    const total = factors[n].reduce((a, b) => a + b, 0);
    if (total < n) {
      continue;
    }
    let bits = 1n;
    for (const d of factors[n]) {
      bits |= bits << BigInt(d);
    }
    const reachable = (target) => ((bits >> BigInt(target)) & 1n) === 1n;
    if (total > n && !reachable(n)) {
      weird.push(n);
    }
    if ((total + n) % 2 === 0 && reachable((total + n) / 2)) {
      equal.push(n);
    }
  }
  return { weird: weird.slice(0, 25), equal };
}
// The four sources enumerate paired divisors up to sqrt(n), then
// backtrack through the sorted list from the largest down. Search
// for the complementary subset, pruning when even all smaller
// divisors together cannot fill the remainder. For n <= 20000 there
// are fewer than 284 proper divisors, bounding the pending stack.
const program = {
  name: `partitions`,
  javascript: `function partitions(limit, odd, weird) {
  let out = "";
  let count = 0;
  let n = 2;
  if (odd === 1) {
    n = 3;
  }
  const divisors = new Array(284).fill(0);
  const upper = new Array(142).fill(0);
  const prefix = new Array(285).fill(0);
  const wanted = new Array(285).fill(0);
  const depth = new Array(285).fill(0);
  while (count < limit) {
    let size = 1;
    let high = 0;
    divisors[0] = 1;
    let d = 2;
    while (d * d <= n) {
      if (n % d === 0) {
        divisors[size] = d;
        size += 1;
        if (d * d < n) {
          upper[high] = Math.floor(n / d);
          high += 1;
        }
      }
      d += 1;
    }
    while (high > 0) {
      high -= 1;
      divisors[size] = upper[high];
      size += 1;
    }
    for (let i = 0; i < size; i++) {
      prefix[i + 1] = prefix[i] + divisors[i];
    }
    const excess = prefix[size] - n;
    if ((weird === 1 && excess > 0) || (weird === 0 && excess >= 0 && excess % 2 === 0)) {
      let target = excess;
      if (weird === 0) {
        target = Math.floor(excess / 2);
      }
      let found = 0;
      let top = 1;
      depth[0] = size;
      wanted[0] = target;
      while (top > 0 && found === 0) {
        top -= 1;
        const rest = wanted[top];
        const k = depth[top];
        if (rest === 0) {
          found = 1;
        } else {
          if (prefix[k] >= rest) {
            const item = divisors[k - 1];
            if (prefix[k - 1] >= rest) {
              wanted[top] = rest;
              depth[top] = k - 1;
              top += 1;
            }
            if (item <= rest) {
              wanted[top] = rest - item;
              depth[top] = k - 1;
              top += 1;
            }
          }
        }
      }
      if (found !== weird) {
        if (count > 0) {
          out += " ";
        }
        out = \`\${out}\${n}\`;
        count += 1;
      }
    }
    n += 1 + odd;
  }
  return out;
}`,
  python: `def partitions(limit, odd, weird):
    out = ""
    count = 0
    n = 2
    if odd == 1:
        n = 3
    divisors = [0] * (284)
    upper = [0] * (142)
    prefix = [0] * (285)
    wanted = [0] * (285)
    depth = [0] * (285)
    while count < limit:
        size = 1
        high = 0
        divisors[0] = 1
        d = 2
        while d * d <= n:
            if n % d == 0:
                divisors[size] = d
                size += 1
                if d * d < n:
                    upper[high] = n // d
                    high += 1
            d += 1
        while high > 0:
            high -= 1
            divisors[size] = upper[high]
            size += 1
        for i in range(0, size):
            prefix[i + 1] = prefix[i] + divisors[i]
        excess = prefix[size] - n
        if (weird == 1 and excess > 0) or (weird == 0 and excess >= 0 and excess % 2 == 0):
            target = excess
            if weird == 0:
                target = excess // 2
            found = 0
            top = 1
            depth[0] = size
            wanted[0] = target
            while top > 0 and found == 0:
                top -= 1
                rest = wanted[top]
                k = depth[top]
                if rest == 0:
                    found = 1
                else:
                    if prefix[k] >= rest:
                        item = divisors[k - 1]
                        if prefix[k - 1] >= rest:
                            wanted[top] = rest
                            depth[top] = k - 1
                            top += 1
                        if item <= rest:
                            wanted[top] = rest - item
                            depth[top] = k - 1
                            top += 1
            if found != weird:
                if count > 0:
                    out += " "
                out = f"{out}{n}"
                count += 1
        n += 1 + odd
    return out`,
  go: `func partitions(limit int, odd int, weird int) string {
  out := ""
  count := 0
  n := 2
  if odd == 1 {
    n = 3
  }
  divisors := make([]int, 284)
  upper := make([]int, 142)
  prefix := make([]int, 285)
  wanted := make([]int, 285)
  depth := make([]int, 285)
  for count < limit {
    size := 1
    high := 0
    divisors[0] = 1
    d := 2
    for d * d <= n {
      if n % d == 0 {
        divisors[size] = d
        size += 1
        if d * d < n {
          upper[high] = n / d
          high += 1
        }
      }
      d += 1
    }
    for high > 0 {
      high -= 1
      divisors[size] = upper[high]
      size += 1
    }
    for i := 0; i < size; i++ {
      prefix[i + 1] = prefix[i] + divisors[i]
    }
    excess := prefix[size] - n
    if (weird == 1 && excess > 0) || (weird == 0 && excess >= 0 && excess % 2 == 0) {
      target := excess
      if weird == 0 {
        target = excess / 2
      }
      found := 0
      top := 1
      depth[0] = size
      wanted[0] = target
      for top > 0 && found == 0 {
        top -= 1
        rest := wanted[top]
        k := depth[top]
        if rest == 0 {
          found = 1
        } else {
          if prefix[k] >= rest {
            item := divisors[k - 1]
            if prefix[k - 1] >= rest {
              wanted[top] = rest
              depth[top] = k - 1
              top += 1
            }
            if item <= rest {
              wanted[top] = rest - item
              depth[top] = k - 1
              top += 1
            }
          }
        }
      }
      if found != weird {
        if count > 0 {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, n)
        count += 1
      }
    }
    n += 1 + odd
  }
  return out
}`,
  rust: `fn partitions(limit: i64, odd: i64, weird: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut n = 2;
  if odd == 1 {
    n = 3;
  }
  let mut divisors = vec![0; (284) as usize];
  let mut upper = vec![0; (142) as usize];
  let mut prefix = vec![0; (285) as usize];
  let mut wanted = vec![0; (285) as usize];
  let mut depth = vec![0; (285) as usize];
  while count < limit {
    let mut size = 1;
    let mut high = 0;
    divisors[(0) as usize] = 1;
    let mut d = 2;
    while d * d <= n {
      if n % d == 0 {
        divisors[(size) as usize] = d;
        size += 1;
        if d * d < n {
          upper[(high) as usize] = n / d;
          high += 1;
        }
      }
      d += 1;
    }
    while high > 0 {
      high -= 1;
      divisors[(size) as usize] = upper[(high) as usize];
      size += 1;
    }
    for i in 0..size {
      prefix[(i + 1) as usize] = prefix[(i) as usize] + divisors[(i) as usize];
    }
    let excess = prefix[(size) as usize] - n;
    if (weird == 1 && excess > 0) || (weird == 0 && excess >= 0 && excess % 2 == 0) {
      let mut target = excess;
      if weird == 0 {
        target = excess / 2;
      }
      let mut found = 0;
      let mut top = 1;
      depth[(0) as usize] = size;
      wanted[(0) as usize] = target;
      while top > 0 && found == 0 {
        top -= 1;
        let rest = wanted[(top) as usize];
        let k = depth[(top) as usize];
        if rest == 0 {
          found = 1;
        } else {
          if prefix[(k) as usize] >= rest {
            let item = divisors[(k - 1) as usize];
            if prefix[(k - 1) as usize] >= rest {
              wanted[(top) as usize] = rest;
              depth[(top) as usize] = k - 1;
              top += 1;
            }
            if item <= rest {
              wanted[(top) as usize] = rest - item;
              depth[(top) as usize] = k - 1;
              top += 1;
            }
          }
        }
      }
      if found != weird {
        if count > 0 {
          out.push_str(" ");
        }
        out = format!("{}{}", out, n);
        count += 1;
      }
    }
    n += 1 + odd;
  }
  return out;
}`,
};
// The required ranges end before 20,000. The separate optional search
// for odd terms excluding multiples of five is outside this bound.
const { weird, equal } = oracle();
const odd = equal.filter((n) => n % 2 !== 0);
if (weird.length !== 25 || equal.length < 220 || odd.length < 40) {
  throw new Error('Insufficient divisor range');
}
const task = {
  ...program,
  pageid: 12282,
  revision: 417731,
  inputs: [
    [1, 0, 1],
    [25, 0, 1],
  ],
  expected: [String(weird[0]), weird.join(' ')],
};
const other = {
  ...program,
  pageid: 12489,
  revision: 419958,
  inputs: [
    [220, 0, 0],
    [40, 1, 0],
  ],
  expected: [equal.slice(0, 220).join(' '), odd.slice(0, 40).join(' ')],
};
export const divisorPartitions = [task, other];
