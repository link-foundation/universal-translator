// Independent check for all d, including even ones. Mark every sum of
// two positive squares once, then look up the residual for each third side.
function missing(limit) {
  const sums = new Uint8Array(limit * limit + 1);
  for (let x = 1; x < limit; x++) {
    for (let y = x; x * x + y * y <= limit * limit; y++) {
      sums[x * x + y * y] = 1;
    }
  }
  const absent = [];
  for (let d = 1; d <= limit; d++) {
    let z = 1;
    while (z < d && !sums[d * d - z * z]) {
      z++;
    }
    if (z === d) {
      absent.push(d);
    }
  }
  return absent.join(' ');
}

// If d is even, all three squares must be 0 modulo 4. Divide all
// four sides by 2 until d is odd. Order a <= b <= c to bound the search.
const inputs = [[1], [3], [10], [2200]];
export const quadruples = {
  pageid: 11682,
  revision: 418358,
  name: 'missing',
  inputs,
  expected: inputs.map(([limit]) => missing(limit)),
  javascript: `function represented(d) {
  while (d % 2 === 0) d = Math.trunc(d / 2);
  let a = 1;
  while (3 * a * a <= d * d) {
    const rest = d * d - a * a;
    let b = a;
    let c = d - 1;
    while (b <= c) {
      const pair = b * b + c * c;
      if (pair === rest) return true;
      if (pair < rest) {
        b++;
      } else {
        c--;
      }
    }
    a++;
  }
  return false;
}

function missing(limit) {
  let out = "";
  for (let d = 1; d <= limit; d++) {
    if (!represented(d)) {
      if (out !== "") out = out + " ";
      out = \`\${out}\${d}\`;
    }
  }
  return out;
}`,
  python: `def represented(d):
    if d % 2 == 0:
        return represented(d // 2)
    c = d - 1
    while 3 * c * c >= d * d:
        remain = d * d - c * c
        a = 1
        b = c
        while a <= b:
            if a * a + b * b == remain:
                return True
            if a * a + b * b > remain:
                b -= 1
            else:
                a += 1
        c -= 1
    return False

def missing(limit):
    result = ""
    for n in range(1, limit + 1):
        if not represented(n):
            if n > 1:
                result += " "
            result = f"{result}{n}"
    return result`,
  go: `func represented(d int) bool {
    for d % 2 == 0 {
        d = d / 2
    }
    for a := 1; 3 * a * a <= d * d; a++ {
        c := d - 1
        b := a
        for b <= c {
            delta := d * d - c * c - a * a - b * b
            if delta == 0 {
                return true
            }
            if delta < 0 {
                c--
            } else {
                b++
            }
        }
    }
    return false
}

func missing(limit int) string {
    out := ""
    for d := 1; d <= limit; d++ {
        if !represented(d) {
            if d > 1 {
                out = out + " "
            }
            out = fmt.Sprintf("%v%v", out, d)
        }
    }
    return out
}`,
  rust: `fn represented(mut d: i64) -> bool {
    while d % 2 == 0 {
        d = d / 2;
    }
    let square = d * d;
    let mut c = d - 1;
    while 3 * c * c >= square {
        let mut a = 1;
        let mut b = c;
        while a <= b {
            let sum = a * a + b * b + c * c;
            if sum == square {
                return true;
            }
            if sum > square {
                b -= 1;
            } else {
                a += 1;
            }
        }
        c -= 1;
    }
    false
}

fn missing(limit: i64) -> String {
    let mut out = String::new();
    for n in 1..(limit + 1) {
        if !represented(n) {
            if n == 1 {
                out = format!("{}", n);
            } else {
                out = format!("{} {}", out, n);
            }
        }
    }
    out
}`,
};
