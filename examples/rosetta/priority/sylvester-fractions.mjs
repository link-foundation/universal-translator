// Direct product-plus-one construction with ordinary fraction addition.
function reference([n]) {
  let denominator = 1n,
    numerator = 0n;
  const terms = [];
  for (let i = 0; i < n; i++) {
    const term = denominator + 1n;
    terms.push(term);
    numerator = numerator * term + denominator;
    denominator *= term;
  }
  return `${terms.join(' ')}\n${numerator}/${denominator}`;
}
// The program holds a = next term. Each step squares a and subtracts
// a-1. The reciprocal sum telescopes to 1 - 1/(a-1). The least digit
// of a is always 2, 3 or 7, so the final subtractions need no borrow.
const inputs = [[1], [2], [10]];
const sylvester = {
  pageid: 13653,
  revision: 417670,
  name: 'sylvester',
  inputs,
  expected: inputs.map(reference),
  javascript: `function sylvester(n) {
  let width = 1;
  for (let t = 0; t < n; t++) width *= 2;
  const a = new Array(width).fill(0);
  a[0] = 2;
  let size = 1;
  let out = "";
  for (let k = 0; k < n + 2; k++) {
    if (k === n) {
      out += "\\n";
      a[0] -= 2;
    } else if (k > n) {
      out += "/";
      a[0]++;
    } else if (k > 0) out += " ";
    let pos = size;
    while (pos > 0) {
      pos--;
      const digit = a[pos];
      out = \`\${out}\${digit}\`;
    }
    if (k < n) {
      const square = new Array(2 * size).fill(0);
      square[0] = 1;
      for (let i = 0; i < size; i++) {
        square[i] -= a[i];
        for (let j = 0; j < size; j++) square[i + j] += a[i] * a[j];
      }
      let carry = 0;
      for (let d = 0; d < size * 2; d++) {
        const value = square[d] + carry + 10;
        a[d] = value % 10;
        carry = Math.floor(value / 10) - 1;
      }
      size *= 2;
      while (a[size - 1] === 0) size--;
    }
  }
  return out;
}`,
  python: `def sylvester(n):
    width = 1
    for t in range(n):
        width *= 2
    a = [0] * width
    a[0] = 2
    size = 1
    out = ""
    for k in range(n + 2):
        if k == n:
            out += "\\n"
            a[0] -= 2
        elif k > n:
            out += "/"
            a[0] += 1
        elif k > 0:
            out += " "
        pos = size
        while pos > 0:
            pos -= 1
            digit = a[pos]
            out = f"{out}{digit}"
        if k < n:
            square = [0] * (2 * size)
            square[0] = 1
            for i in range(size):
                square[i] -= a[i]
                for j in range(size):
                    square[i + j] += a[i] * a[j]
            carry = 0
            for d in range(size * 2):
                value = square[d] + carry + 10
                a[d] = value % 10
                carry = value // 10 - 1
            size *= 2
            while a[size - 1] == 0:
                size -= 1
    return out`,
  go: `func sylvester(n int) string {
  width := 1
  for t := 0; t < n; t++ { width *= 2 }
  a := make([]int, width)
  a[0] = 2
  size := 1
  out := ""
  for k := 0; k < n + 2; k++ {
    if k == n {
      out += "\\n"
      a[0] -= 2
    } else if k > n {
      out += "/"
      a[0]++
    } else if k > 0 { out += " " }
    pos := size
    for pos > 0 {
      pos--
      digit := a[pos]
      out = fmt.Sprintf("%v%v", out, digit)
    }
    if k < n {
      square := make([]int, 2 * size)
      square[0] = 1
      for i := 0; i < size; i++ {
        square[i] -= a[i]
        for j := 0; j < size; j++ { square[i + j] += a[i] * a[j] }
      }
      carry := 0
      for d := 0; d < size * 2; d++ {
        value := square[d] + carry + 10
        a[d] = value % 10
        carry = value / 10 - 1
      }
      size *= 2
      for a[size - 1] == 0 { size-- }
    }
  }
  return out
}`,
  rust: `fn sylvester(n: i64) -> String {
  let mut width = 1;
  for _t in 0..n { width *= 2; }
  let mut a = vec![0; width as usize];
  a[0] = 2;
  let mut size = 1;
  let mut out = String::new();
  for k in 0..n + 2 {
    if k == n {
      out.push_str("\\n");
      a[0] -= 2;
    } else if k > n {
      out.push_str("/");
      a[0] += 1;
    } else if k > 0 { out.push_str(" "); }
    let mut pos = size;
    while pos > 0 {
      pos -= 1;
      let digit = a[pos as usize];
      out = format!("{}{}", out, digit);
    }
    if k < n {
      let mut square = vec![0; (2 * size) as usize];
      square[0] = 1;
      for i in 0..size {
        square[i as usize] -= a[i as usize];
        for j in 0..size {
          square[(i + j) as usize] += a[i as usize] * a[j as usize];
        }
      }
      let mut carry = 0;
      for d in 0..size * 2 {
        let value = square[d as usize] + carry + 10;
        a[d as usize] = value % 10;
        carry = value / 10 - 1;
      }
      size *= 2;
      while a[(size - 1) as usize] == 0 { size -= 1; }
    }
  }
  out
}`,
};
export const sylvesterFractions = [sylvester];
