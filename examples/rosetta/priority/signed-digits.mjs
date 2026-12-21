// Enumerate signed integer partitions of the digit string. Sort
// the solutions by the decisions (join, add, subtract) at each gap.
// The references enumerate ternary gap codes, then sort the actual
// nonnegative sums to count equal runs and detect missing values.
function expected([target]) {
  const solutions = [],
    counts = new Map();
  function split(digit, sum, expr) {
    if (digit === 10) {
      if (sum === target) {
        solutions.push(expr);
      }
      if (sum >= 0) {
        counts.set(sum, (counts.get(sum) ?? 0) + 1);
      }
      return;
    }
    let value = 0;
    for (let end = digit; end <= 9; end++) {
      value = value * 10 + end;
      split(end + 1, sum + value, expr + (expr ? '+' : '') + value);
      split(end + 1, sum - value, `${expr}-${value}`);
    }
  }
  split(1, 0, '');
  function key(s) {
    let code = s.startsWith('-') ? 1 : 0;
    for (let d = 2; d <= 9; d++) {
      const op = s[s.indexOf(String(d)) - 1];
      code = code * 3 + (op === '+' ? 1 : op === '-' ? 2 : 0);
    }
    return code;
  }
  solutions.sort((a, b) => key(a) - key(b));
  const sums = [...counts.keys()].sort((a, b) => a - b);
  const best = sums.reduce((a, b) => (counts.get(a) >= counts.get(b) ? a : b));
  let missing = 1;
  while (counts.has(missing)) {
    missing++;
  }
  return [
    ...solutions,
    `${best} ${counts.get(best)} ${missing}`,
    sums.slice(-10).reverse().join(' '),
  ].join('\n');
}
const inputs = [[100], [211]];
const task = {
  pageid: 11549,
  revision: 420916,
  inputs,
  expected: inputs.map(expected),
  name: `expressions`,
  javascript: `function expressions(target) {
  let out = "";
  let codes = 1;
  for (let d = 2; d < 10; d++) {
    codes = codes * 3;
  }
  const sums = new Array(codes * 2).fill(0);
  const choices = new Array(10).fill(0);
  let length = 0;
  for (let code = 0; code < codes * 2; code++) {
    let sign = 1;
    if (code >= codes) {
      sign = 0 - 1;
    }
    let current = 1;
    let total = 0;
    let rest = code % codes;
    let step = codes;
    for (let digit = 2; digit < 10; digit++) {
      step = Math.floor(step / 3);
      const op = Math.floor(rest / step);
      rest = rest % step;
      choices[digit] = op;
      if (op === 0) {
        current = current * 10 + digit;
      } else {
        total += sign * current;
        current = digit;
        sign = 3 - 2 * op;
      }
    }
    total += sign * current;
    if (total >= 0) {
      sums[length] = total;
      length += 1;
    }
    if (total === target) {
      if (code >= codes) {
        out += "-";
      }
      out += "1";
      for (let n = 2; n < 10; n++) {
        if (choices[n] === 1) {
          out += "+";
        }
        if (choices[n] === 2) {
          out += "-";
        }
        out = \`\${out}\${n}\`;
      }
      out += "\\n";
    }
  }
  let gap = Math.floor(length / 2);
  while (gap > 0) {
    for (let index = gap; index < length; index++) {
      const item = sums[index];
      let pos = index;
      while (pos >= gap && sums[pos - gap] > item) {
        sums[pos] = sums[pos - gap];
        pos -= gap;
      }
      sums[pos] = item;
    }
    gap = Math.floor(gap / 2);
  }
  let missing = 1;
  let best = 0;
  let most = 0;
  let i = 0;
  while (i < length) {
    const start = i;
    const value = sums[i];
    while (i < length && sums[i] === value) {
      i += 1;
    }
    if (i - start > most) {
      most = i - start;
      best = value;
    }
    if (value === missing) {
      missing += 1;
    }
  }
  out = \`\${out}\${best}\`;
  out += " ";
  out = \`\${out}\${most}\`;
  out += " ";
  out = \`\${out}\${missing}\`;
  out += "\\n";
  let shown = 0;
  let last = 0;
  while (shown < 10) {
    i -= 1;
    const high = sums[i];
    if (high !== last) {
      if (shown > 0) {
        out += " ";
      }
      out = \`\${out}\${high}\`;
      last = high;
      shown += 1;
    }
  }
  return out;
}`,
  python: `def expressions(target):
    out = ""
    codes = 1
    for d in range(2, 10):
        codes = codes * 3
    sums = [0] * (codes * 2)
    choices = [0] * (10)
    length = 0
    for code in range(0, codes * 2):
        sign = 1
        if code >= codes:
            sign = 0 - 1
        current = 1
        total = 0
        rest = code % codes
        step = codes
        for digit in range(2, 10):
            step = step // 3
            op = rest // step
            rest = rest % step
            choices[digit] = op
            if op == 0:
                current = current * 10 + digit
            else:
                total += sign * current
                current = digit
                sign = 3 - 2 * op
        total += sign * current
        if total >= 0:
            sums[length] = total
            length += 1
        if total == target:
            if code >= codes:
                out += "-"
            out += "1"
            for n in range(2, 10):
                if choices[n] == 1:
                    out += "+"
                if choices[n] == 2:
                    out += "-"
                out = f"{out}{n}"
            out += "\\n"
    gap = length // 2
    while gap > 0:
        for index in range(gap, length):
            item = sums[index]
            pos = index
            while pos >= gap and sums[pos - gap] > item:
                sums[pos] = sums[pos - gap]
                pos -= gap
            sums[pos] = item
        gap = gap // 2
    missing = 1
    best = 0
    most = 0
    i = 0
    while i < length:
        start = i
        value = sums[i]
        while i < length and sums[i] == value:
            i += 1
        if i - start > most:
            most = i - start
            best = value
        if value == missing:
            missing += 1
    out = f"{out}{best}"
    out += " "
    out = f"{out}{most}"
    out += " "
    out = f"{out}{missing}"
    out += "\\n"
    shown = 0
    last = 0
    while shown < 10:
        i -= 1
        high = sums[i]
        if high != last:
            if shown > 0:
                out += " "
            out = f"{out}{high}"
            last = high
            shown += 1
    return out`,
  go: `func expressions(target int) string {
  out := ""
  codes := 1
  for d := 2; d < 10; d++ {
    codes = codes * 3
  }
  sums := make([]int, codes * 2)
  choices := make([]int, 10)
  length := 0
  for code := 0; code < codes * 2; code++ {
    sign := 1
    if code >= codes {
      sign = 0 - 1
    }
    current := 1
    total := 0
    rest := code % codes
    step := codes
    for digit := 2; digit < 10; digit++ {
      step = step / 3
      op := rest / step
      rest = rest % step
      choices[digit] = op
      if op == 0 {
        current = current * 10 + digit
      } else {
        total += sign * current
        current = digit
        sign = 3 - 2 * op
      }
    }
    total += sign * current
    if total >= 0 {
      sums[length] = total
      length += 1
    }
    if total == target {
      if code >= codes {
        out += "-"
      }
      out += "1"
      for n := 2; n < 10; n++ {
        if choices[n] == 1 {
          out += "+"
        }
        if choices[n] == 2 {
          out += "-"
        }
        out = fmt.Sprintf("%v%v", out, n)
      }
      out += "\\n"
    }
  }
  gap := length / 2
  for gap > 0 {
    for index := gap; index < length; index++ {
      item := sums[index]
      pos := index
      for pos >= gap && sums[pos - gap] > item {
        sums[pos] = sums[pos - gap]
        pos -= gap
      }
      sums[pos] = item
    }
    gap = gap / 2
  }
  missing := 1
  best := 0
  most := 0
  i := 0
  for i < length {
    start := i
    value := sums[i]
    for i < length && sums[i] == value {
      i += 1
    }
    if i - start > most {
      most = i - start
      best = value
    }
    if value == missing {
      missing += 1
    }
  }
  out = fmt.Sprintf("%v%v", out, best)
  out += " "
  out = fmt.Sprintf("%v%v", out, most)
  out += " "
  out = fmt.Sprintf("%v%v", out, missing)
  out += "\\n"
  shown := 0
  last := 0
  for shown < 10 {
    i -= 1
    high := sums[i]
    if high != last {
      if shown > 0 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, high)
      last = high
      shown += 1
    }
  }
  return out
}`,
  rust: `fn expressions(target: i64) -> String {
  let mut out = String::new();
  let mut codes = 1;
  for _d in 2..10 {
    codes = codes * 3;
  }
  let mut sums = vec![0; (codes * 2) as usize];
  let mut choices = vec![0; (10) as usize];
  let mut length = 0;
  for code in 0..codes * 2 {
    let mut sign = 1;
    if code >= codes {
      sign = 0 - 1;
    }
    let mut current = 1;
    let mut total = 0;
    let mut rest = code % codes;
    let mut step = codes;
    for digit in 2..10 {
      step = step / 3;
      let op = rest / step;
      rest = rest % step;
      choices[(digit) as usize] = op;
      if op == 0 {
        current = current * 10 + digit;
      } else {
        total += sign * current;
        current = digit;
        sign = 3 - 2 * op;
      }
    }
    total += sign * current;
    if total >= 0 {
      sums[(length) as usize] = total;
      length += 1;
    }
    if total == target {
      if code >= codes {
        out.push_str("-");
      }
      out.push_str("1");
      for n in 2..10 {
        if choices[(n) as usize] == 1 {
          out.push_str("+");
        }
        if choices[(n) as usize] == 2 {
          out.push_str("-");
        }
        out = format!("{}{}", out, n);
      }
      out.push_str("\\n");
    }
  }
  let mut gap = length / 2;
  while gap > 0 {
    for index in gap..length {
      let item = sums[(index) as usize];
      let mut pos = index;
      while pos >= gap && sums[(pos - gap) as usize] > item {
        sums[(pos) as usize] = sums[(pos - gap) as usize];
        pos -= gap;
      }
      sums[(pos) as usize] = item;
    }
    gap = gap / 2;
  }
  let mut missing = 1;
  let mut best = 0;
  let mut most = 0;
  let mut i = 0;
  while i < length {
    let start = i;
    let value = sums[(i) as usize];
    while i < length && sums[(i) as usize] == value {
      i += 1;
    }
    if i - start > most {
      most = i - start;
      best = value;
    }
    if value == missing {
      missing += 1;
    }
  }
  out = format!("{}{}", out, best);
  out.push_str(" ");
  out = format!("{}{}", out, most);
  out.push_str(" ");
  out = format!("{}{}", out, missing);
  out.push_str("\\n");
  let mut shown = 0;
  let mut last = 0;
  while shown < 10 {
    i -= 1;
    let high = sums[(i) as usize];
    if high != last {
      if shown > 0 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, high);
      last = high;
      shown += 1;
    }
  }
  return out;
}`,
};
export const signedDigits = [task];
