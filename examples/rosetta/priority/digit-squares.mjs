import { withText } from './strings.mjs';
// Search roots in ascending order, starting at the first square of
// the minimum possible width. For complete (zero-free) listings,
// reject a square early if its residue cannot equal the digit sum.
// The first-square task admits repeated digits and extra positions.
const program = {
  name: `squares`,
  javascript: `function squares(base, omitZero, symbols) {
  let lower = 1;
  for (let i = 1; i < base - omitZero; i++) {
    lower = lower * base;
  }
  let lo = 0;
  let hi = 1;
  while (hi * hi < lower) {
    hi = hi * 2;
  }
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (mid * mid < lower) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const limit = lower * base;
  const target = Math.floor(base * (base - 1) / 2) % (base - 1);
  const stamps = new Array(base).fill(0);
  let root = hi;
  let count = 0;
  let out = "";
  while ((omitZero === 1 && root * root < limit) || (omitZero === 0 && count === 0)) {
    const square = root * root;
    if (omitZero === 0 || square % (base - 1) === target) {
      let n = square;
      let used = 0;
      while (n > 0) {
        const digit = n % base;
        if (stamps[digit] !== root && digit >= omitZero) {
          stamps[digit] = root;
          used += 1;
        }
        n = Math.floor(n / base);
      }
      if (used + omitZero === base) {
        count += 1;
        for (let part = 0; part < omitZero + 1; part++) {
          let value = square;
          if (part < omitZero) {
            value = root;
          }
          let place = 1;
          while (place * base <= value) {
            place = place * base;
          }
          while (place > 0) {
            const index = Math.floor(value / place) % base;
            const symbol = ut_scalar_at(symbols, index);
            out += symbol;
            place = Math.floor(place / base);
          }
          if (omitZero === 1) {
            out += " ";
          }
        }
      }
    }
    root += 1;
  }
  if (omitZero === 1) {
    out = \`\${out}\${count}\`;
  }
  return out;
}`,
  python: `def squares(base, omitZero, symbols):
    lower = 1
    for i in range(1, base - omitZero):
        lower = lower * base
    lo = 0
    hi = 1
    while hi * hi < lower:
        hi = hi * 2
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if mid * mid < lower:
            lo = mid
        else:
            hi = mid
    limit = lower * base
    target = base * (base - 1) // 2 % (base - 1)
    stamps = [0] * (base)
    root = hi
    count = 0
    out = ""
    while (omitZero == 1 and root * root < limit) or (omitZero == 0 and count == 0):
        square = root * root
        if omitZero == 0 or square % (base - 1) == target:
            n = square
            used = 0
            while n > 0:
                digit = n % base
                if stamps[digit] != root and digit >= omitZero:
                    stamps[digit] = root
                    used += 1
                n = n // base
            if used + omitZero == base:
                count += 1
                for part in range(0, omitZero + 1):
                    value = square
                    if part < omitZero:
                        value = root
                    place = 1
                    while place * base <= value:
                        place = place * base
                    while place > 0:
                        index = value // place % base
                        symbol = ut_scalar_at(symbols, index)
                        out += symbol
                        place = place // base
                    if omitZero == 1:
                        out += " "
        root += 1
    if omitZero == 1:
        out = f"{out}{count}"
    return out`,
  go: `func squares(base int, omitZero int, symbols string) string {
  lower := 1
  for i := 1; i < base - omitZero; i++ {
    lower = lower * base
  }
  lo := 0
  hi := 1
  for hi * hi < lower {
    hi = hi * 2
  }
  for lo + 1 < hi {
    mid := (lo + hi) / 2
    if mid * mid < lower {
      lo = mid
    } else {
      hi = mid
    }
  }
  limit := lower * base
  target := base * (base - 1) / 2 % (base - 1)
  stamps := make([]int, base)
  root := hi
  count := 0
  out := ""
  for (omitZero == 1 && root * root < limit) || (omitZero == 0 && count == 0) {
    square := root * root
    if omitZero == 0 || square % (base - 1) == target {
      n := square
      used := 0
      for n > 0 {
        digit := n % base
        if stamps[digit] != root && digit >= omitZero {
          stamps[digit] = root
          used += 1
        }
        n = n / base
      }
      if used + omitZero == base {
        count += 1
        for part := 0; part < omitZero + 1; part++ {
          value := square
          if part < omitZero {
            value = root
          }
          place := 1
          for place * base <= value {
            place = place * base
          }
          for place > 0 {
            index := value / place % base
            symbol := ut_scalar_at(symbols, index)
            out += symbol
            place = place / base
          }
          if omitZero == 1 {
            out += " "
          }
        }
      }
    }
    root += 1
  }
  if omitZero == 1 {
    out = fmt.Sprintf("%v%v", out, count)
  }
  return out
}`,
  rust: `fn squares(base: i64, omitZero: i64, symbols: &str) -> String {
  let mut lower = 1;
  for i in 1..base - omitZero {
    lower = lower * base;
  }
  let mut lo = 0;
  let mut hi = 1;
  while hi * hi < lower {
    hi = hi * 2;
  }
  while lo + 1 < hi {
    let mid = (lo + hi) / 2;
    if mid * mid < lower {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  let limit = lower * base;
  let target = base * (base - 1) / 2 % (base - 1);
  let mut stamps = vec![0; (base) as usize];
  let mut root = hi;
  let mut count = 0;
  let mut out = String::new();
  while (omitZero == 1 && root * root < limit) || (omitZero == 0 && count == 0) {
    let square = root * root;
    if omitZero == 0 || square % (base - 1) == target {
      let mut n = square;
      let mut used = 0;
      while n > 0 {
        let digit = n % base;
        if stamps[(digit) as usize] != root && digit >= omitZero {
          stamps[(digit) as usize] = root;
          used += 1;
        }
        n = n / base;
      }
      if used + omitZero == base {
        count += 1;
        for part in 0..omitZero + 1 {
          let mut value = square;
          if part < omitZero {
            value = root;
          }
          let mut place = 1;
          while place * base <= value {
            place = place * base;
          }
          while place > 0 {
            let index = value / place % base;
            let symbol = ut_scalar_at(&symbols, index);
            out.push_str(&symbol);
            place = place / base;
          }
          if omitZero == 1 {
            out.push_str(" ");
          }
        }
      }
    }
    root += 1;
  }
  if omitZero == 1 {
    out = format!("{}{}", out, count);
  }
  return out;
}`,
};
const digits = '0123456789ab';
function first([base]) {
  for (let root = Math.ceil(Math.sqrt(base ** (base - 1))); ; root++) {
    const str = (root * root).toString(base);
    if (new Set(str).size === base) {
      return str;
    }
  }
}
function all([base]) {
  const pairs = [];
  const target = digits.slice(1, base);
  for (
    let root = Math.ceil(Math.sqrt(base ** (base - 2))),
      end = base ** (base - 1);
    root * root < end;
    root++
  ) {
    const str = (root * root).toString(base);
    if (
      str.length === target.length &&
      !str.includes('0') &&
      [...str].sort().join('') === target
    ) {
      pairs.push(`${root.toString(base)} ${str}`);
    }
  }
  return [...pairs, pairs.length].join(' ');
}
const withZero = Array.from({ length: 11 }, (_, i) => [i + 2, 0, digits]);
const nonzero = Array.from({ length: 11 }, (_, i) => [i + 2, 1, digits]);
const unique = withText({
  pageid: 12373,
  revision: 417317,
  inputs: withZero,
  expected: withZero.map(first),
  ...program,
});
const missing = withText({
  pageid: 18416,
  revision: 417529,
  inputs: nonzero,
  expected: nonzero.map(all),
  ...program,
});
export const digitSquares = [unique, missing];
