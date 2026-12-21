// The references try all decimal substitutions, including leaving
// the digit unchanged so primes cannot qualify. For the independent
// check, mark every string reachable from a prime in zero-padded
// form. Restrict changes to positions present in the candidate.
function candidates() {
  const composite = new Uint8Array(10000),
    hit = new Uint8Array(10000);
  for (let p = 2; p < 10000; p++) {
    if (composite[p]) {
      continue;
    }
    for (let j = p * p; j < 10000; j += p) {
      composite[j] = 1;
    }
    for (let width = String(p).length; width <= 4; width++) {
      const chars = [...String(p).padStart(width, '0')];
      for (let i = 0; i < width; i++) {
        const saved = chars[i];
        for (let d = 0; d < 10; d++) {
          chars[i] = String(d);
          if (chars[0] !== '0') {
            hit[Number(chars.join(''))] = 1;
          }
        }
        chars[i] = saved;
      }
    }
  }
  return Array.from({ length: 9998 }, (_, i) => i + 2).filter((n) => !hit[n]);
}
const values = candidates();
if (values.length < 600) {
  throw Error('Increase oracle range');
}
const inputs = [
  [1, 1],
  [35, 1],
  [600, 0],
];
const task = {
  pageid: 12655,
  revision: 416959,
  inputs,
  expected: inputs.map(([rank, list]) =>
    list ? values.slice(0, rank).join(' ') : String(values[rank - 1])
  ),
  name: `substitutions`,
  javascript: `function substitutions(rank, list) {
  let out = "";
  let count = 0;
  let n = 2;
  while (count < rank) {
    let place = 1;
    let found = 0;
    while (place <= n && found === 0) {
      const old = Math.floor(n / place) % 10;
      let digit = 0;
      while (digit <= 9 && found === 0) {
        const value = n + (digit - old) * place;
        if (value > 1) {
          let d = 2;
          while (d * d <= value && value % d !== 0) {
            d += 1;
          }
          if (d * d > value) {
            found = 1;
          }
        }
        digit += 1;
      }
      place = place * 10;
    }
    if (found === 0) {
      count += 1;
      if (list === 1 || count === rank) {
        if (list === 1 && count > 1) {
          out += " ";
        }
        out = \`\${out}\${n}\`;
      }
    }
    n += 1;
  }
  return out;
}`,
  python: `def substitutions(rank, list):
    out = ""
    count = 0
    n = 2
    while count < rank:
        place = 1
        found = 0
        while place <= n and found == 0:
            old = n // place % 10
            digit = 0
            while digit <= 9 and found == 0:
                value = n + (digit - old) * place
                if value > 1:
                    d = 2
                    while d * d <= value and value % d != 0:
                        d += 1
                    if d * d > value:
                        found = 1
                digit += 1
            place = place * 10
        if found == 0:
            count += 1
            if list == 1 or count == rank:
                if list == 1 and count > 1:
                    out += " "
                out = f"{out}{n}"
        n += 1
    return out`,
  go: `func substitutions(rank int, list int) string {
  out := ""
  count := 0
  n := 2
  for count < rank {
    place := 1
    found := 0
    for place <= n && found == 0 {
      old := n / place % 10
      digit := 0
      for digit <= 9 && found == 0 {
        value := n + (digit - old) * place
        if value > 1 {
          d := 2
          for d * d <= value && value % d != 0 {
            d += 1
          }
          if d * d > value {
            found = 1
          }
        }
        digit += 1
      }
      place = place * 10
    }
    if found == 0 {
      count += 1
      if list == 1 || count == rank {
        if list == 1 && count > 1 {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, n)
      }
    }
    n += 1
  }
  return out
}`,
  rust: `fn substitutions(rank: i64, list: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut n = 2;
  while count < rank {
    let mut place = 1;
    let mut found = 0;
    while place <= n && found == 0 {
      let old = n / place % 10;
      let mut digit = 0;
      while digit <= 9 && found == 0 {
        let value = n + (digit - old) * place;
        if value > 1 {
          let mut d = 2;
          while d * d <= value && value % d != 0 {
            d += 1;
          }
          if d * d > value {
            found = 1;
          }
        }
        digit += 1;
      }
      place = place * 10;
    }
    if found == 0 {
      count += 1;
      if list == 1 || count == rank {
        if list == 1 && count > 1 {
          out.push_str(" ");
        }
        out = format!("{}{}", out, n);
      }
    }
    n += 1;
  }
  return out;
}`,
};
export const changedDigits = [task];
