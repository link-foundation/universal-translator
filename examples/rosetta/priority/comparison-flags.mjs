import { withText } from './strings.mjs';
// Report equality, inequality, before and after, first case-sensitive
// and then folding ASCII capitals. Compare decimal text lexically.
// Scalar order is checked independently by comparing code points.
const upper = Array.from({ length: 26 }, (_, i) =>
  String.fromCodePoint(65 + i)
).join('');
const lower = upper.toLowerCase();
const pairs = [
  ['', ''],
  ['', 'a'],
  ['Ab', 'ab'],
  ['cat', 'CAT'],
  ['z', 'Zoo'],
  ['Zoo', 'z'],
  ['apple', 'apples'],
  ['2', '10'],
  ['012', '12'],
  ['β', '🍏'],
  ['🍏', '🍎'],
  ['é', 'é'],
];
function flags(a, b) {
  const x = [...a],
    y = [...b];
  let order = x.length - y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) {
      order = x[i].codePointAt(0) - y[i].codePointAt(0);
      break;
    }
  }
  return [order === 0, order !== 0, order < 0, order > 0].map(Number).join('');
}
const compare = withText({
  pageid: 9295,
  revision: 420104,
  inputs: pairs.map(([a, b]) => [a, b, upper, lower]),
  expected: pairs.map(
    ([a, b]) => `${flags(a, b)} ${flags(a.toLowerCase(), b.toLowerCase())}`
  ),
  name: `compare`,
  javascript: `function compare(left, right, upper, lower) {
  let out = "";
  let order = ut_scalar_compare(left, right);
  for (let mode = 0; mode < 2; mode++) {
    if (mode === 1) {
      out += " ";
      let a = "";
      let b = "";
      for (let side = 0; side < 2; side++) {
        let n = ut_scalar_length(left);
        if (side === 1) {
          n = ut_scalar_length(right);
        }
        for (let i = 0; i < n; i++) {
          let ch = ut_scalar_at(left, i);
          if (side === 1) {
            ch = ut_scalar_at(right, i);
          }
          for (let j = 0; j < 26; j++) {
            if (ut_scalar_compare(ch, ut_scalar_at(upper, j)) === 0) {
              ch = ut_scalar_at(lower, j);
            }
          }
          if (side === 0) {
            a += ch;
          } else {
            b += ch;
          }
        }
      }
      order = ut_scalar_compare(a, b);
    }
    if (order === 0) {
      out += "1";
    } else {
      out += "0";
    }
    if (order !== 0) {
      out += "1";
    } else {
      out += "0";
    }
    if (order < 0) {
      out += "1";
    } else {
      out += "0";
    }
    if (order > 0) {
      out += "1";
    } else {
      out += "0";
    }
  }
  return out;
}`,
  python: `def compare(left, right, upper, lower):
    out = ""
    order = ut_scalar_compare(left, right)
    for mode in range(0, 2):
        if mode == 1:
            out += " "
            a = ""
            b = ""
            for side in range(0, 2):
                n = ut_scalar_length(left)
                if side == 1:
                    n = ut_scalar_length(right)
                for i in range(0, n):
                    ch = ut_scalar_at(left, i)
                    if side == 1:
                        ch = ut_scalar_at(right, i)
                    for j in range(0, 26):
                        if ut_scalar_compare(ch, ut_scalar_at(upper, j)) == 0:
                            ch = ut_scalar_at(lower, j)
                    if side == 0:
                        a += ch
                    else:
                        b += ch
            order = ut_scalar_compare(a, b)
        if order == 0:
            out += "1"
        else:
            out += "0"
        if order != 0:
            out += "1"
        else:
            out += "0"
        if order < 0:
            out += "1"
        else:
            out += "0"
        if order > 0:
            out += "1"
        else:
            out += "0"
    return out`,
  go: `func compare(left string, right string, upper string, lower string) string {
  out := ""
  order := ut_scalar_compare(left, right)
  for mode := 0; mode < 2; mode++ {
    if mode == 1 {
      out += " "
      a := ""
      b := ""
      for side := 0; side < 2; side++ {
        n := ut_scalar_length(left)
        if side == 1 {
          n = ut_scalar_length(right)
        }
        for i := 0; i < n; i++ {
          ch := ut_scalar_at(left, i)
          if side == 1 {
            ch = ut_scalar_at(right, i)
          }
          for j := 0; j < 26; j++ {
            if ut_scalar_compare(ch, ut_scalar_at(upper, j)) == 0 {
              ch = ut_scalar_at(lower, j)
            }
          }
          if side == 0 {
            a += ch
          } else {
            b += ch
          }
        }
      }
      order = ut_scalar_compare(a, b)
    }
    if order == 0 {
      out += "1"
    } else {
      out += "0"
    }
    if order != 0 {
      out += "1"
    } else {
      out += "0"
    }
    if order < 0 {
      out += "1"
    } else {
      out += "0"
    }
    if order > 0 {
      out += "1"
    } else {
      out += "0"
    }
  }
  return out
}`,
  rust: `fn compare(left: &str, right: &str, upper: &str, lower: &str) -> String {
  let mut out = String::new();
  let mut order = ut_scalar_compare(left, right);
  for mode in 0..2 {
    if mode == 1 {
      out.push_str(" ");
      let mut a = String::new();
      let mut b = String::new();
      for side in 0..2 {
        let mut n = ut_scalar_length(left);
        if side == 1 {
          n = ut_scalar_length(right);
        }
        for i in 0..n {
          let mut ch = ut_scalar_at(left, i);
          if side == 1 {
            ch = ut_scalar_at(right, i);
          }
          for j in 0..26 {
            if ut_scalar_compare(&ch, &ut_scalar_at(upper, j)) == 0 {
              ch = ut_scalar_at(lower, j);
            }
          }
          if side == 0 {
            a.push_str(&ch);
          } else {
            b.push_str(&ch);
          }
        }
      }
      order = ut_scalar_compare(&a, &b);
    }
    if order == 0 {
      out.push_str("1");
    } else {
      out.push_str("0");
    }
    if order != 0 {
      out.push_str("1");
    } else {
      out.push_str("0");
    }
    if order < 0 {
      out.push_str("1");
    } else {
      out.push_str("0");
    }
    if order > 0 {
      out.push_str("1");
    } else {
      out.push_str("0");
    }
  }
  return out;
}`,
});
export const comparisonFlags = [compare];
