// Modes 0–3 select ordinary, prime, blind prime and palindromic
// prime cyclops numbers. Generate by inserting a central zero into
// zero-free digits. Check independently by joining equal-width
// strings and testing divisibility against a small prime table.
const primes = [];
for (let n = 2; n * n <= 10000000; n++) {
  if (primes.every((d) => n % d)) {
    primes.push(n);
  }
}
function prime(n) {
  if (n >= 10000000) {
    throw Error('Increase prime table');
  }
  return n > 1 && primes.every((p) => p * p > n || n % p);
}
function casesFor([mode, limit]) {
  const results = mode === 0 ? [0] : [];
  for (let left = 1; left < 1000; left++) {
    const a = String(left);
    if (a.includes('0')) {
      continue;
    }
    for (let right = 10 ** (a.length - 1); right < 10 ** a.length; right++) {
      const b = String(right);
      if (b.includes('0') || (mode === 3 && a !== [...b].reverse().join(''))) {
        continue;
      }
      const n = Number(`${a}0${b}`);
      if (mode && !prime(n)) {
        continue;
      }
      if (mode === 2 && !prime(Number(a + b))) {
        continue;
      }
      results.push(n);
      if (results.length === limit) {
        return results.join(' ');
      }
    }
  }
  throw Error('More digits needed');
}
const inputs = [0, 1, 2, 3].map((mode) => [mode, 50]);
const cyclops = {
  pageid: 13690,
  revision: 419309,
  inputs,
  expected: inputs.map(casesFor),
  name: `cyclops`,
  javascript: `function cyclops(mode, limit) {
  let out = "";
  let count = 0;
  if (mode === 0) {
    out += "0";
    count = 1;
  }
  let left = 1;
  let scale = 10;
  while (count < limit) {
    if (left === scale) {
      scale = scale * 10;
    }
    let reverse = 0;
    let rest = left;
    let valid = 1;
    while (rest > 0) {
      const digit = rest % 10;
      if (digit === 0) {
        valid = 0;
      }
      reverse = reverse * 10 + digit;
      rest = Math.floor(rest / 10);
    }
    if (valid === 1) {
      let right = Math.floor(scale / 10);
      let stop = scale;
      if (mode === 3) {
        right = reverse;
        stop = reverse + 1;
      }
      while (right < stop && count < limit) {
        let good = 1;
        let check = right;
        while (check > 0) {
          if (check % 10 === 0) {
            good = 0;
          }
          check = Math.floor(check / 10);
        }
        const value = left * scale * 10 + right;
        let rounds = 1;
        if (mode === 2) {
          rounds = 2;
        }
        if (mode === 0) {
          rounds = 0;
        }
        for (let round = 0; round < rounds; round++) {
          let test = value;
          if (round === 1) {
            test = left * scale + right;
          }
          let divisor = 2;
          while (divisor * divisor <= test && good === 1) {
            if (test % divisor === 0) {
              good = 0;
            }
            divisor += 1;
          }
        }
        if (good === 1) {
          if (count > 0) {
            out += " ";
          }
          out = \`\${out}\${value}\`;
          count += 1;
        }
        right += 1;
      }
    }
    left += 1;
  }
  return out;
}`,
  python: `def cyclops(mode, limit):
    out = ""
    count = 0
    if mode == 0:
        out += "0"
        count = 1
    left = 1
    scale = 10
    while count < limit:
        if left == scale:
            scale = scale * 10
        reverse = 0
        rest = left
        valid = 1
        while rest > 0:
            digit = rest % 10
            if digit == 0:
                valid = 0
            reverse = reverse * 10 + digit
            rest = rest // 10
        if valid == 1:
            right = scale // 10
            stop = scale
            if mode == 3:
                right = reverse
                stop = reverse + 1
            while right < stop and count < limit:
                good = 1
                check = right
                while check > 0:
                    if check % 10 == 0:
                        good = 0
                    check = check // 10
                value = left * scale * 10 + right
                rounds = 1
                if mode == 2:
                    rounds = 2
                if mode == 0:
                    rounds = 0
                for round in range(0, rounds):
                    test = value
                    if round == 1:
                        test = left * scale + right
                    divisor = 2
                    while divisor * divisor <= test and good == 1:
                        if test % divisor == 0:
                            good = 0
                        divisor += 1
                if good == 1:
                    if count > 0:
                        out += " "
                    out = f"{out}{value}"
                    count += 1
                right += 1
        left += 1
    return out`,
  go: `func cyclops(mode int, limit int) string {
  out := ""
  count := 0
  if mode == 0 {
    out += "0"
    count = 1
  }
  left := 1
  scale := 10
  for count < limit {
    if left == scale {
      scale = scale * 10
    }
    reverse := 0
    rest := left
    valid := 1
    for rest > 0 {
      digit := rest % 10
      if digit == 0 {
        valid = 0
      }
      reverse = reverse * 10 + digit
      rest = rest / 10
    }
    if valid == 1 {
      right := scale / 10
      stop := scale
      if mode == 3 {
        right = reverse
        stop = reverse + 1
      }
      for right < stop && count < limit {
        good := 1
        check := right
        for check > 0 {
          if check % 10 == 0 {
            good = 0
          }
          check = check / 10
        }
        value := left * scale * 10 + right
        rounds := 1
        if mode == 2 {
          rounds = 2
        }
        if mode == 0 {
          rounds = 0
        }
        for round := 0; round < rounds; round++ {
          test := value
          if round == 1 {
            test = left * scale + right
          }
          divisor := 2
          for divisor * divisor <= test && good == 1 {
            if test % divisor == 0 {
              good = 0
            }
            divisor += 1
          }
        }
        if good == 1 {
          if count > 0 {
            out += " "
          }
          out = fmt.Sprintf("%v%v", out, value)
          count += 1
        }
        right += 1
      }
    }
    left += 1
  }
  return out
}`,
  rust: `fn cyclops(mode: i64, limit: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  if mode == 0 {
    out.push_str("0");
    count = 1;
  }
  let mut left = 1;
  let mut scale = 10;
  while count < limit {
    if left == scale {
      scale = scale * 10;
    }
    let mut reverse = 0;
    let mut rest = left;
    let mut valid = 1;
    while rest > 0 {
      let digit = rest % 10;
      if digit == 0 {
        valid = 0;
      }
      reverse = reverse * 10 + digit;
      rest = rest / 10;
    }
    if valid == 1 {
      let mut right = scale / 10;
      let mut stop = scale;
      if mode == 3 {
        right = reverse;
        stop = reverse + 1;
      }
      while right < stop && count < limit {
        let mut good = 1;
        let mut check = right;
        while check > 0 {
          if check % 10 == 0 {
            good = 0;
          }
          check = check / 10;
        }
        let value = left * scale * 10 + right;
        let mut rounds = 1;
        if mode == 2 {
          rounds = 2;
        }
        if mode == 0 {
          rounds = 0;
        }
        for round in 0..rounds {
          let mut test = value;
          if round == 1 {
            test = left * scale + right;
          }
          let mut divisor = 2;
          while divisor * divisor <= test && good == 1 {
            if test % divisor == 0 {
              good = 0;
            }
            divisor += 1;
          }
        }
        if good == 1 {
          if count > 0 {
            out.push_str(" ");
          }
          out = format!("{}{}", out, value);
          count += 1;
        }
        right += 1;
      }
    }
    left += 1;
  }
  return out;
}`,
};
export const cyclopsDigits = [cyclops];
