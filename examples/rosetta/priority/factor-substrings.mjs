// Published first ten and stretch results from revision 417206.
// The search independently enumerates every possible position of a prime
// divisor p <= sqrt(limit). For a prefix followed by p and some suffix,
// the suffix must be congruent to minus the shifted prefix modulo p.
// With no suffix, the unshifted prefix must itself be divisible by p.
// Store a divisor for each possible cofactor coprime to six. The numbers
// 6k-1 and 6k+1 have distinct indices after integer division by three.
const first = [
  15317, 59177, 83731, 119911, 183347, 192413, 1819231, 2111317, 2237411,
  3129361, 5526173, 11610313, 13436683, 13731373, 13737841, 13831103, 15813251,
  17692313, 19173071, 28118827,
];
const inputs = [[15316], [15317], [3200000], [30000000]];

export const factorSubstrings = {
  pageid: 14117,
  revision: 417206,
  name: 'subfactors',
  inputs,
  expected: inputs.map(([limit]) => first.filter((n) => n <= limit).join(' ')),
  javascript: `function subfactors(limit) {
  const bound = Math.floor(limit / 11);
  let factor = new Array(Math.floor(bound / 3) + 1).fill(0);
  let d = 5;
  while (d * d <= bound) {
    if (d % 3 !== 0 && factor[Math.floor(d / 3)] === 0) {
      let m = d * d;
      while (m <= bound) {
        if (m % 3 !== 0) {
          factor[Math.floor(m / 3)] = d;
        }
        m += 2 * d;
      }
    }
    d += 2;
  }
  let hits = new Array(20).fill(0);
  let count = 0;
  let prime = 11;
  while (prime * prime <= limit) {
    if (prime % 3 !== 0 && factor[Math.floor(prime / 3)] === 0) {
      let width = 100;
      while (width <= prime) {
        width *= 10;
      }
      let shift = 1;
      while (prime * shift <= limit) {
        const stride = width * shift;
        let step = stride;
        if (shift === 1) {
          step *= prime;
        }
        let prefix = 0;
        while (prefix + prime * shift <= limit) {
          let suffix = (prime - prefix % prime) % prime;
          while (suffix < shift) {
            const k = prefix + prime * shift + suffix;
            if (k >= prime * prime && k <= limit && k % 2 !== 0 && k % 3 !== 0 && k % 5 !== 0 && k % 7 !== 0) {
              let rest = Math.floor(k / prime);
              while (rest > 1) {
                let q = factor[Math.floor(rest / 3)];
                if (q === 0) {
                  q = rest;
                }
                let scale = 100;
                while (scale <= q) {
                  scale *= 10;
                }
                let part = k;
                while (part >= q && part % scale !== q) {
                  part = Math.floor(part / 10);
                }
                if (part < q) {
                  break;
                }
                rest = Math.floor(rest / q);
              }
              if (rest === 1) {
                let pos = 0;
                while (pos < count && hits[pos] < k) {
                  pos += 1;
                }
                if (pos < 20 && hits[pos] !== k) {
                  if (count < 20) {
                    count += 1;
                  }
                  let slot = count - 1;
                  while (slot > pos) {
                    hits[slot] = hits[slot - 1];
                    slot -= 1;
                  }
                  hits[pos] = k;
                }
              }
            }
            suffix += prime;
          }
          prefix += step;
        }
        shift *= 10;
      }
    }
    prime += 2;
  }
  let out = "";
  for (let i = 0; i < count; i++) {
    if (i > 0) {
      out += " ";
    }
    out = \`\${out}\${hits[i]}\`;
  }
  return out;
}`,
  python: `def subfactors(limit):
    bound = limit // 11
    factor = [0] * ((bound // 3) + 1)
    d = 5
    while d * d <= bound:
        if d % 3 != 0 and factor[d // 3] == 0:
            m = d * d
            while m <= bound:
                if m % 3 != 0:
                    factor[m // 3] = d
                m += 2 * d
        d += 2
    hits = [0] * (20)
    count = 0
    prime = 11
    while prime * prime <= limit:
        if prime % 3 != 0 and factor[prime // 3] == 0:
            width = 100
            while width <= prime:
                width *= 10
            shift = 1
            while prime * shift <= limit:
                stride = width * shift
                step = stride
                if shift == 1:
                    step *= prime
                prefix = 0
                while prefix + prime * shift <= limit:
                    suffix = (prime - prefix % prime) % prime
                    while suffix < shift:
                        k = prefix + prime * shift + suffix
                        if k >= prime * prime and k <= limit and k % 2 != 0 and k % 3 != 0 and k % 5 != 0 and k % 7 != 0:
                            rest = k // prime
                            while rest > 1:
                                q = factor[rest // 3]
                                if q == 0:
                                    q = rest
                                scale = 100
                                while scale <= q:
                                    scale *= 10
                                part = k
                                while part >= q and part % scale != q:
                                    part = part // 10
                                if part < q:
                                    break
                                rest = rest // q
                            if rest == 1:
                                pos = 0
                                while pos < count and hits[pos] < k:
                                    pos += 1
                                if pos < 20 and hits[pos] != k:
                                    if count < 20:
                                        count += 1
                                    slot = count - 1
                                    while slot > pos:
                                        hits[slot] = hits[slot - 1]
                                        slot -= 1
                                    hits[pos] = k
                        suffix += prime
                    prefix += step
                shift *= 10
        prime += 2
    out = ""
    for i in range(0, count):
        if i > 0:
            out += " "
        out = f"{out}{hits[i]}"
    return out`,
  go: `func subfactors(limit int) string {
  bound := limit / 11
  factor := make([]int, (bound / 3) + 1)
  d := 5
  for d * d <= bound {
    if d % 3 != 0 && factor[d / 3] == 0 {
      m := d * d
      for m <= bound {
        if m % 3 != 0 {
          factor[m / 3] = d
        }
        m += 2 * d
      }
    }
    d += 2
  }
  hits := make([]int, 20)
  count := 0
  prime := 11
  for prime * prime <= limit {
    if prime % 3 != 0 && factor[prime / 3] == 0 {
      width := 100
      for width <= prime {
        width *= 10
      }
      shift := 1
      for prime * shift <= limit {
        stride := width * shift
        step := stride
        if shift == 1 {
          step *= prime
        }
        prefix := 0
        for prefix + prime * shift <= limit {
          suffix := (prime - prefix % prime) % prime
          for suffix < shift {
            k := prefix + prime * shift + suffix
            if k >= prime * prime && k <= limit && k % 2 != 0 && k % 3 != 0 && k % 5 != 0 && k % 7 != 0 {
              rest := k / prime
              for rest > 1 {
                q := factor[rest / 3]
                if q == 0 {
                  q = rest
                }
                scale := 100
                for scale <= q {
                  scale *= 10
                }
                part := k
                for part >= q && part % scale != q {
                  part = part / 10
                }
                if part < q {
                  break
                }
                rest = rest / q
              }
              if rest == 1 {
                pos := 0
                for pos < count && hits[pos] < k {
                  pos += 1
                }
                if pos < 20 && hits[pos] != k {
                  if count < 20 {
                    count += 1
                  }
                  slot := count - 1
                  for slot > pos {
                    hits[slot] = hits[slot - 1]
                    slot -= 1
                  }
                  hits[pos] = k
                }
              }
            }
            suffix += prime
          }
          prefix += step
        }
        shift *= 10
      }
    }
    prime += 2
  }
  out := ""
  for i := 0; i < count; i++ {
    if i > 0 {
      out += " "
    }
    out = fmt.Sprintf("%v%v", out, hits[i])
  }
  return out
}`,
  rust: `fn subfactors(limit: i64) -> String {
  let bound = limit / 11;
  let mut factor = vec![0; ((bound / 3) + 1) as usize];
  let mut d = 5;
  while d * d <= bound {
    if d % 3 != 0 && factor[(d / 3) as usize] == 0 {
      let mut m = d * d;
      while m <= bound {
        if m % 3 != 0 {
          factor[(m / 3) as usize] = d;
        }
        m += 2 * d;
      }
    }
    d += 2;
  }
  let mut hits = vec![0; (20) as usize];
  let mut count = 0;
  let mut prime = 11;
  while prime * prime <= limit {
    if prime % 3 != 0 && factor[(prime / 3) as usize] == 0 {
      let mut width = 100;
      while width <= prime {
        width *= 10;
      }
      let mut shift = 1;
      while prime * shift <= limit {
        let stride = width * shift;
        let mut step = stride;
        if shift == 1 {
          step *= prime;
        }
        let mut prefix = 0;
        while prefix + prime * shift <= limit {
          let mut suffix = (prime - prefix % prime) % prime;
          while suffix < shift {
            let k = prefix + prime * shift + suffix;
            if k >= prime * prime && k <= limit && k % 2 != 0 && k % 3 != 0 && k % 5 != 0 && k % 7 != 0 {
              let mut rest = k / prime;
              while rest > 1 {
                let mut q = factor[(rest / 3) as usize];
                if q == 0 {
                  q = rest;
                }
                let mut scale = 100;
                while scale <= q {
                  scale *= 10;
                }
                let mut part = k;
                while part >= q && part % scale != q {
                  part = part / 10;
                }
                if part < q {
                  break;
                }
                rest = rest / q;
              }
              if rest == 1 {
                let mut pos = 0;
                while pos < count && hits[pos as usize] < k {
                  pos += 1;
                }
                if pos < 20 && hits[pos as usize] != k {
                  if count < 20 {
                    count += 1;
                  }
                  let mut slot = count - 1;
                  while slot > pos {
                    hits[slot as usize] = hits[(slot - 1) as usize];
                    slot -= 1;
                  }
                  hits[pos as usize] = k;
                }
              }
            }
            suffix += prime;
          }
          prefix += step;
        }
        shift *= 10;
      }
    }
    prime += 2;
  }
  let mut out = String::from("");
  for i in 0..count {
    if i > 0 {
      out.push_str(" ");
    }
    out = format!("{}{}", out, hits[i as usize]);
  }
  return out;
}`,
};
