// For limit=10^k only primes below 11 can occur. Give each
// exponent the independent choices 0 or >= k. The references
// instead generate products of powers k..2k-1, removing duplicates
// by sorted insertion. Check the array capacity on all inputs.
function expected([k, limit]) {
  const values = [1];
  for (const p of [2, 3, 5, 7]) {
    const prior = values.slice();
    for (let power = p ** k; power <= limit; power *= p) {
      for (const x of prior) {
        if (x * power <= limit) {
          values.push(x * power);
        }
      }
    }
  }
  values.sort((a, b) => a - b);
  if (values.length > 256) {
    throw Error('Increase product array');
  }
  return [values.length, ...values.slice(0, 5), ...values.slice(-5)].join(' ');
}
const inputs = Array.from({ length: 9 }, (_, i) => [i + 2, 10 ** (i + 2)]);
const task = {
  pageid: 12738,
  revision: 420875,
  inputs,
  expected: inputs.map(expected),
  name: `powerful`,
  javascript: `function powerful(k, limit) {
  const values = new Array(256).fill(0);
  values[0] = 1;
  let count = 1;
  const previous = new Array(256).fill(0);
  for (let exponent = k; exponent < 2 * k; exponent++) {
    const prior = count;
    for (let i = 0; i < prior; i++) {
      previous[i] = values[i];
    }
    let base = 2;
    let done = 0;
    while (done === 0) {
      let power = 1;
      let degree = 0;
      while (degree < exponent && power <= limit) {
        power = power * base;
        degree += 1;
      }
      if (power > limit) {
        done = 1;
      } else {
        const upper = Math.floor(limit / power);
        let index = 0;
        while (index < prior && previous[index] <= upper) {
          const value = power * previous[index];
          let pos = 0;
          while (pos < count && values[pos] < value) {
            pos += 1;
          }
          if (pos === count || values[pos] !== value) {
            let j = count;
            while (j > pos) {
              values[j] = values[j - 1];
              j -= 1;
            }
            values[pos] = value;
            count += 1;
          }
          index += 1;
        }
      }
      base += 1;
    }
  }
  let out = "";
  out = \`\${out}\${count}\`;
  for (let offset = 0; offset < 5; offset++) {
    const first = values[offset];
    out += " ";
    out = \`\${out}\${first}\`;
  }
  for (let tail = count - 5; tail < count; tail++) {
    const last = values[tail];
    out += " ";
    out = \`\${out}\${last}\`;
  }
  return out;
}`,
  python: `def powerful(k, limit):
    values = [0] * (256)
    values[0] = 1
    count = 1
    previous = [0] * (256)
    for exponent in range(k, 2 * k):
        prior = count
        for i in range(0, prior):
            previous[i] = values[i]
        base = 2
        done = 0
        while done == 0:
            power = 1
            degree = 0
            while degree < exponent and power <= limit:
                power = power * base
                degree += 1
            if power > limit:
                done = 1
            else:
                upper = limit // power
                index = 0
                while index < prior and previous[index] <= upper:
                    value = power * previous[index]
                    pos = 0
                    while pos < count and values[pos] < value:
                        pos += 1
                    if pos == count or values[pos] != value:
                        j = count
                        while j > pos:
                            values[j] = values[j - 1]
                            j -= 1
                        values[pos] = value
                        count += 1
                    index += 1
            base += 1
    out = ""
    out = f"{out}{count}"
    for offset in range(0, 5):
        first = values[offset]
        out += " "
        out = f"{out}{first}"
    for tail in range(count - 5, count):
        last = values[tail]
        out += " "
        out = f"{out}{last}"
    return out`,
  go: `func powerful(k int, limit int) string {
  values := make([]int, 256)
  values[0] = 1
  count := 1
  previous := make([]int, 256)
  for exponent := k; exponent < 2 * k; exponent++ {
    prior := count
    for i := 0; i < prior; i++ {
      previous[i] = values[i]
    }
    base := 2
    done := 0
    for done == 0 {
      power := 1
      degree := 0
      for degree < exponent && power <= limit {
        power = power * base
        degree += 1
      }
      if power > limit {
        done = 1
      } else {
        upper := limit / power
        index := 0
        for index < prior && previous[index] <= upper {
          value := power * previous[index]
          pos := 0
          for pos < count && values[pos] < value {
            pos += 1
          }
          if pos == count || values[pos] != value {
            j := count
            for j > pos {
              values[j] = values[j - 1]
              j -= 1
            }
            values[pos] = value
            count += 1
          }
          index += 1
        }
      }
      base += 1
    }
  }
  out := ""
  out = fmt.Sprintf("%v%v", out, count)
  for offset := 0; offset < 5; offset++ {
    first := values[offset]
    out += " "
    out = fmt.Sprintf("%v%v", out, first)
  }
  for tail := count - 5; tail < count; tail++ {
    last := values[tail]
    out += " "
    out = fmt.Sprintf("%v%v", out, last)
  }
  return out
}`,
  rust: `fn powerful(k: i64, limit: i64) -> String {
  let mut values = vec![0; (256) as usize];
  values[(0) as usize] = 1;
  let mut count = 1;
  let mut previous = vec![0; (256) as usize];
  for exponent in k..2 * k {
    let prior = count;
    for i in 0..prior {
      previous[(i) as usize] = values[(i) as usize];
    }
    let mut base = 2;
    let mut done = 0;
    while done == 0 {
      let mut power: i64 = 1;
      let mut degree = 0;
      while degree < exponent && power <= limit {
        power = power * base;
        degree += 1;
      }
      if power > limit {
        done = 1;
      } else {
        let upper = limit / power;
        let mut index = 0;
        while index < prior && previous[(index) as usize] <= upper {
          let value = power * previous[(index) as usize];
          let mut pos = 0;
          while pos < count && values[(pos) as usize] < value {
            pos += 1;
          }
          if pos == count || values[(pos) as usize] != value {
            let mut j = count;
            while j > pos {
              values[(j) as usize] = values[(j - 1) as usize];
              j -= 1;
            }
            values[(pos) as usize] = value;
            count += 1;
          }
          index += 1;
        }
      }
      base += 1;
    }
  }
  let mut out = String::new();
  out = format!("{}{}", out, count);
  for offset in 0..5 {
    let first = values[(offset) as usize];
    out.push_str(" ");
    out = format!("{}{}", out, first);
  }
  for tail in count - 5..count {
    let last = values[(tail) as usize];
    out.push_str(" ");
    out = format!("{}{}", out, last);
  }
  return out;
}`,
};
export const powerfulProducts = [task];
