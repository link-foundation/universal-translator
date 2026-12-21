// For the required seeds, compare complementary divisor pairs
// against direct addition of proper divisors. Retain the repeated
// term to show where a cycle closes. Include 95 for an aspiring path.
function expected([seed]) {
  const path = [];
  let n = seed;
  let kind = 'non-terminating';
  while (path.length < 16) {
    const index = path.indexOf(n);
    path.push(n);
    if (n === 0) {
      kind = 'terminating';
      break;
    }
    if (index !== -1) {
      const period = path.length - 1 - index;
      kind =
        index === 0
          ? (['', 'perfect', 'amicable'][period] ?? 'sociable')
          : period === 1
            ? 'aspiring'
            : 'cyclic';
      break;
    }
    if (n > 2 ** 47 || path.length === 16) {
      break;
    }
    let sum = 0;
    for (let d = 1; d <= n / 2; d++) {
      if (n % d === 0) {
        sum += d;
      }
    }
    n = sum;
  }
  return [...path, kind].join(' ');
}
const inputs = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 28, 496, 220, 1184, 12496, 1264460,
  790, 909, 562, 1064, 1488, 95,
].map((n) => [n]);
const task = {
  pageid: 10467,
  revision: 420319,
  inputs,
  expected: inputs.map(expected),
  name: `aliquot`,
  javascript: `function aliquot(seed) {
  let out = "";
  let n = seed;
  let length = 0;
  const path = new Array(16).fill(0);
  let finished = 0;
  while (finished === 0) {
    out = \`\${out}\${n}\`;
    out += " ";
    let index = 0;
    while (index < length && path[index] !== n) {
      index += 1;
    }
    if (n === 0) {
      out += "terminating";
      finished = 1;
    } else {
      if (index < length) {
        const period = length - index;
        if (index === 0) {
          if (period === 1) {
            out += "perfect";
          }
          if (period === 2) {
            out += "amicable";
          }
          if (period > 2) {
            out += "sociable";
          }
        } else {
          if (period === 1) {
            out += "aspiring";
          } else {
            out += "cyclic";
          }
        }
        finished = 1;
      } else {
        if (length === 15 || n > 140737488355328) {
          out += "non-terminating";
          finished = 1;
        } else {
          path[length] = n;
          length += 1;
          let sum = 0;
          if (n > 1) {
            sum = 1;
          }
          let d = 2;
          while (d * d <= n) {
            if (n % d === 0) {
              sum += d;
              if (d * d !== n) {
                sum += Math.floor(n / d);
              }
            }
            d += 1;
          }
          n = sum;
        }
      }
    }
  }
  return out;
}`,
  python: `def aliquot(seed):
    out = ""
    n = seed
    length = 0
    path = [0] * (16)
    finished = 0
    while finished == 0:
        out = f"{out}{n}"
        out += " "
        index = 0
        while index < length and path[index] != n:
            index += 1
        if n == 0:
            out += "terminating"
            finished = 1
        else:
            if index < length:
                period = length - index
                if index == 0:
                    if period == 1:
                        out += "perfect"
                    if period == 2:
                        out += "amicable"
                    if period > 2:
                        out += "sociable"
                else:
                    if period == 1:
                        out += "aspiring"
                    else:
                        out += "cyclic"
                finished = 1
            else:
                if length == 15 or n > 140737488355328:
                    out += "non-terminating"
                    finished = 1
                else:
                    path[length] = n
                    length += 1
                    sum = 0
                    if n > 1:
                        sum = 1
                    d = 2
                    while d * d <= n:
                        if n % d == 0:
                            sum += d
                            if d * d != n:
                                sum += n // d
                        d += 1
                    n = sum
    return out`,
  go: `func aliquot(seed int) string {
  out := ""
  n := seed
  length := 0
  path := make([]int, 16)
  finished := 0
  for finished == 0 {
    out = fmt.Sprintf("%v%v", out, n)
    out += " "
    index := 0
    for index < length && path[index] != n {
      index += 1
    }
    if n == 0 {
      out += "terminating"
      finished = 1
    } else {
      if index < length {
        period := length - index
        if index == 0 {
          if period == 1 {
            out += "perfect"
          }
          if period == 2 {
            out += "amicable"
          }
          if period > 2 {
            out += "sociable"
          }
        } else {
          if period == 1 {
            out += "aspiring"
          } else {
            out += "cyclic"
          }
        }
        finished = 1
      } else {
        if length == 15 || n > 140737488355328 {
          out += "non-terminating"
          finished = 1
        } else {
          path[length] = n
          length += 1
          sum := 0
          if n > 1 {
            sum = 1
          }
          d := 2
          for d * d <= n {
            if n % d == 0 {
              sum += d
              if d * d != n {
                sum += n / d
              }
            }
            d += 1
          }
          n = sum
        }
      }
    }
  }
  return out
}`,
  rust: `fn aliquot(seed: i64) -> String {
  let mut out = String::new();
  let mut n = seed;
  let mut length = 0;
  let mut path = vec![0; (16) as usize];
  let mut finished = 0;
  while finished == 0 {
    out = format!("{}{}", out, n);
    out.push_str(" ");
    let mut index = 0;
    while index < length && path[(index) as usize] != n {
      index += 1;
    }
    if n == 0 {
      out.push_str("terminating");
      finished = 1;
    } else {
      if index < length {
        let period = length - index;
        if index == 0 {
          if period == 1 {
            out.push_str("perfect");
          }
          if period == 2 {
            out.push_str("amicable");
          }
          if period > 2 {
            out.push_str("sociable");
          }
        } else {
          if period == 1 {
            out.push_str("aspiring");
          } else {
            out.push_str("cyclic");
          }
        }
        finished = 1;
      } else {
        if length == 15 || n > 140737488355328 {
          out.push_str("non-terminating");
          finished = 1;
        } else {
          path[(length) as usize] = n;
          length += 1;
          let mut sum = 0;
          if n > 1 {
            sum = 1;
          }
          let mut d = 2;
          while d * d <= n {
            if n % d == 0 {
              sum += d;
              if d * d != n {
                sum += n / d;
              }
            }
            d += 1;
          }
          n = sum;
        }
      }
    }
  }
  return out;
}`,
};
export const aliquotPaths = [task];
