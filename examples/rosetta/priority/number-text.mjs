import { withText } from './strings.mjs';

const extraction = [
  [
    [
      0, 1, 2, 4, 6, 7, 8, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
      25, 27, 28, 29, 30, 31, 32, 33, 35, 36, 37, 38, 39,
    ],
    '0-2,4,6-8,11,12,14-25,27-33,35-39',
  ],
  [
    [-6, -3, -2, -1, 3, 4, 5, 7, 8, 9, 10, 11, 14, 15, 17, 18, 19, 20],
    '-6,-3--1,3-5,7-11,14,15,17-20',
  ],
  [[-1, 0, 1, 4, 5], '-1-1,4,5'],
  [[0], '0'],
  [[], ''],
];
const compress = {
  pageid: 5320,
  revision: 417579,
  name: 'compress',
  inputs: extraction.map(([values]) => [values]),
  expected: extraction.map(([, s]) => s),
  javascript: `function compress(values) {
  let output = "";
  let i = 0;
  while (i < values.length) {
    if (i > 0) {
      output += ",";
    }
    output = \`\${output}\${values[i]}\`;
    let j = i;
    while (j + 1 < values.length && values[j + 1] === values[j] + 1) {
      j++;
    }
    if (j > i + 1) {
      output = \`\${output}-\${values[j]}\`;
      i = j;
    }
    i++;
  }
  return output;
}`,
  python: `def compress(values):
    result = ""
    start = 0
    for i in range(len(values)):
        if i + 1 == len(values) or values[i + 1] != values[i] + 1:
            if start != 0:
                result += ","
            result = f"{result}{values[start]}"
            if i == start + 1:
                result = f"{result},{values[i]}"
            if i > start + 1:
                result = f"{result}-{values[i]}"
            start = i + 1
    return result`,
  go: `func compress(values []int) string {
    line := ""
    i := 0
    for i < len(values) {
        begin := i
        for i + 1 < len(values) && values[i + 1] - values[i] == 1 {
            i++
        }
        if begin != 0 {
            line += ","
        }
        line = fmt.Sprintf("%v%v", line, values[begin])
        if i == begin + 1 {
            line = fmt.Sprintf("%v,%v", line, values[i])
        }
        if i >= begin + 2 {
            line = fmt.Sprintf("%v-%v", line, values[i])
        }
        i++
    }
    return line
}`,
  rust: `fn compress(values: Vec<i64>) -> String {
    let n = values.len() as i64;
    let mut line = String::new();
    let mut start = 0;
    while start < n {
        if start != 0 {
            line.push_str(",");
        }
        let first = values[start as usize];
        line = format!("{}{}", line, first);
        let mut end = start + 1;
        while end < n && values[end as usize] == first + end - start {
            end += 1;
        }
        if end > start + 2 {
            line = format!("{}-{}", line, values[(end - 1) as usize]);
            start = end;
        } else {
            start += 1;
        }
    }
    return line;
}`,
};

// Exercise the inverse operation with the same literal pairs. Hyphens
// at the start of a number denote its sign, including after a range dash.
const expand = withText({
  pageid: 5321,
  revision: 419925,
  name: 'expand',
  inputs: extraction.map(([, s]) => [s]),
  expected: extraction.map(([values]) => values.join(',')),
  javascript: `function expand(text) {
  const size = ut_scalar_length(text);
  let output = "";
  let pos = 0;
  let previous = 0;
  let range = 0;
  while (pos < size) {
    let sign = 1;
    if (ut_scalar_compare(ut_scalar_at(text, pos), "-") === 0) {
      sign = -1;
      pos++;
    }
    let value = 0;
    while (pos < size && ut_scalar_compare(ut_scalar_at(text, pos), "0") >= 0) {
      let d = 0;
      while (ut_scalar_compare(ut_scalar_at("0123456789", d), ut_scalar_at(text, pos)) !== 0) {
        d++;
      }
      value = 10 * value + d;
      pos++;
    }
    value *= sign;
    if (range === 1) {
      for (let k = previous + 1; k < value; k++) {
        output = \`\${output},\${k}\`;
      }
    }
    if (ut_scalar_length(output) > 0) {
      output += ",";
    }
    output = \`\${output}\${value}\`;
    previous = value;
    range = 0;
    if (pos < size && ut_scalar_compare(ut_scalar_at(text, pos), "-") === 0) {
      range = 1;
    }
    pos++;
  }
  return output;
}`,
  python: `def expand(text):
    out = ""
    value = 0
    sign = 1
    reading = 0
    pending = 0
    lower = 0
    for i in range(ut_scalar_length(text) + 1):
        c = ","
        if i < ut_scalar_length(text):
            c = ut_scalar_at(text, i)
        if ut_scalar_compare(c, "0") >= 0:
            d = 0
            while ut_scalar_compare(ut_scalar_at("0123456789", d), c) != 0:
                d += 1
            value = value * 10 + d
            reading = 1
        else:
            if reading == 0:
                sign = -1
            else:
                value *= sign
                if ut_scalar_compare(c, "-") == 0:
                    lower = value
                    pending = 1
                else:
                    if pending == 0:
                        lower = value
                    for k in range(lower, value + 1):
                        if ut_scalar_length(out) > 0:
                            out += ","
                        out = f"{out}{k}"
                    pending = 0
                sign = 1
                reading = 0
                value = 0
    return out`,
  go: `func expand(text string) string {
    n := ut_scalar_length(text)
    pos := 0
    output := ""
    start := 0
    pending := 0
    for pos < n {
        sign := 1
        if ut_scalar_compare(ut_scalar_at(text, pos), "-") == 0 {
            pos++
            sign = -1
        }
        v := 0
        for pos < n && ut_scalar_compare(ut_scalar_at(text, pos), "0") >= 0 {
            ch := ut_scalar_at(text, pos)
            d := 9
            for ut_scalar_compare(ut_scalar_at("0123456789", d), ch) != 0 {
                d--
            }
            v = v * 10 + d
            pos++
        }
        v *= sign
        if pending == 0 {
            start = v
        }
        if pos < n && ut_scalar_compare(ut_scalar_at(text, pos), "-") == 0 {
            pending = 1
        } else {
            for i := start; i <= v; i++ {
                if ut_scalar_length(output) > 0 {
                    output += ","
                }
                output = fmt.Sprintf("%v%v", output, i)
            }
            pending = 0
        }
        pos++
    }
    return output
}`,
  rust: `fn expand(text: &str) -> String {
    let mut output = String::new();
    let mut i = 0;
    let n = ut_scalar_length(text);
    let mut lower = 0;
    let mut range = 0;
    while i < n {
        let mut sign = 1;
        if ut_scalar_compare(&ut_scalar_at(text, i), "-") == 0 {
            sign = -1;
            i += 1;
        }
        let mut v = 0;
        while i < n && ut_scalar_compare(&ut_scalar_at(text, i), "0") >= 0 {
            let digit = ut_scalar_at(text, i);
            let mut d = 0;
            while ut_scalar_compare(&digit, &ut_scalar_at("0123456789", d)) != 0 {
                d += 1;
            }
            v = 10 * v + sign * d;
            i += 1;
        }
        if range == 0 {
            lower = v;
        }
        for k in lower..v + 1 {
            if ut_scalar_length(&output) > 0 {
                output.push_str(",");
            }
            output = format!("{}{}", output, k);
        }
        lower = v + 1;
        range = 0;
        if i < n && ut_scalar_compare(&ut_scalar_at(text, i), "-") == 0 {
            range = 1;
        }
        i += 1;
    }
    return output;
}`,
});

const linearPairs = [
  [[1, 2, 3], 'e(1) + 2*e(2) + 3*e(3)'],
  [[0, 1, 2, 3], 'e(2) + 2*e(3) + 3*e(4)'],
  [[1, 0, 3, 4], 'e(1) + 3*e(3) + 4*e(4)'],
  [[1, 2, 0], 'e(1) + 2*e(2)'],
  [[0, 0, 0], '0'],
  [[0], '0'],
  [[1, 1, 1], 'e(1) + e(2) + e(3)'],
  [[-1, -1, -1], '-e(1) - e(2) - e(3)'],
  [[-1, -2, 0, -3], '-e(1) - 2*e(2) - 3*e(4)'],
  [[-1], '-e(1)'],
  [[0, -23, 0, 4], '-23*e(2) + 4*e(4)'],
  [[], '0'],
];
const linear = {
  pageid: 10834,
  revision: 417245,
  name: 'linear',
  inputs: linearPairs.map(([v]) => [v]),
  expected: linearPairs.map(([, s]) => s),
  javascript: `function linear(values) {
  let result = "";
  let terms = 0;
  for (let i = 0; i < values.length; i++) {
    let v = values[i];
    if (v !== 0) {
      if (v < 0) {
        if (terms === 0) {
          result += "-";
        } else {
          result += " - ";
        }
        v = -v;
      } else {
        if (terms > 0) {
          result += " + ";
        }
      }
      if (v > 1) {
        result = \`\${result}\${v}*\`;
      }
      const index = i + 1;
      result = \`\${result}e(\${index})\`;
      terms++;
    }
  }
  if (terms === 0) {
    return "0";
  }
  return result;
}`,
  python: `def linear(values):
    out = ""
    for index in range(1, len(values) + 1):
        v = values[index - 1]
        if v != 0:
            if out != "":
                if v < 0:
                    out += " - "
                else:
                    out += " + "
            else:
                if v < 0:
                    out += "-"
            if v < 0:
                v = -v
            if v != 1:
                out = f"{out}{v}*"
            out = f"{out}e({index})"
    if out == "":
        return "0"
    return out`,
  go: `func linear(values []int) string {
    out := ""
    for k := 0; k < len(values); k++ {
        v := values[k]
        if v != 0 {
            if v > 0 && out != "" {
                out += " + "
            }
            if v < 0 {
                if out == "" {
                    out += "-"
                } else {
                    out += " - "
                }
                v = -v
            }
            if v != 1 {
                out = fmt.Sprintf("%v%v*", out, v)
            }
            index := k + 1
            out = fmt.Sprintf("%ve(%v)", out, index)
        }
    }
    if out == "" {
        return "0"
    }
    return out
}`,
  rust: `fn linear(values: Vec<i64>) -> String {
    let n = values.len() as i64;
    let mut out = String::new();
    let mut written = 0;
    for i in 0..n {
        let mut v = values[i as usize];
        if v != 0 {
            if v < 0 {
                if written == 0 {
                    out.push_str("-");
                } else {
                    out.push_str(" - ");
                }
                v = -v;
            } else {
                if written != 0 {
                    out.push_str(" + ");
                }
            }
            if v > 1 {
                out = format!("{}{}*", out, v);
            }
            let index = i + 1;
            out = format!("{}e({})", out, index);
            written += 1;
        }
    }
    if written == 0 {
        out.push_str("0");
    }
    return out;
}`,
};

// Decimal string order provides a separate oracle for the integer-only
// comparison. All concatenations fit in JavaScript's safe integer range.
const sets = [
  [1, 34, 3, 98, 9, 76, 45, 4],
  [54, 546, 548, 60],
  [1, 11, 111],
  [12, 121, 120],
  [90, 909, 99],
  [42],
];
const largest = {
  pageid: 9408,
  revision: 417417,
  name: 'largest',
  inputs: sets.map((v) => [v]),
  expected: sets.map((v) =>
    Number(
      v
        .map(String)
        .sort((a, b) => (a + b === b + a ? 0 : a + b > b + a ? -1 : 1))
        .join('')
    )
  ),
  javascript: `function largest(a) {
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    let best = i;
    let base = 10;
    while (base <= a[best]) {
      base *= 10;
    }
    for (let j = i + 1; j < a.length; j++) {
      let scale = 10;
      while (scale <= a[j]) {
        scale *= 10;
      }
      if (a[j] * base + a[best] > a[best] * scale + a[j]) {
        best = j;
        base = scale;
      }
    }
    total = total * base + a[best];
    const old = a[i];
    a[i] = a[best];
    a[best] = old;
  }
  return total;
}`,
  python: `def largest(a):
    n = len(a)
    shifts = [10] * n
    for i in range(n):
        while shifts[i] <= a[i]:
            shifts[i] *= 10
    result = 0
    for end in range(n):
        j = n - 1
        while j > end:
            if a[j] * (shifts[j - 1] - 1) > a[j - 1] * (shifts[j] - 1):
                old = a[j]
                a[j] = a[j - 1]
                a[j - 1] = old
                prior = shifts[j]
                shifts[j] = shifts[j - 1]
                shifts[j - 1] = prior
            j -= 1
        result = result * shifts[end] + a[end]
    return result`,
  go: `func largest(a []int) int {
    n := len(a)
    powers := make([]int, n)
    for i := 0; i < n; i++ {
        v := a[i]
        p := 10
        for p <= v {
            p *= 10
        }
        j := i
        for j > 0 && v * powers[j - 1] + a[j - 1] > a[j - 1] * p + v {
            powers[j] = powers[j - 1]
            a[j] = a[j - 1]
            j--
        }
        a[j] = v
        powers[j] = p
    }
    answer := 0
    for k := 0; k < n; k++ {
        answer = answer * powers[k] + a[k]
    }
    return answer
}`,
  rust: `fn largest(mut a: Vec<i64>) -> i64 {
    let n = a.len() as i64;
    let mut result = 0;
    for i in 0..n {
        let mut v = a[i as usize];
        let mut shift = 10;
        while shift <= v {
            shift *= 10;
        }
        for j in i + 1..n {
            let other = a[j as usize];
            let mut p = 10;
            while p <= other {
                p *= 10;
            }
            if v * p + other < other * shift + v {
                a[j as usize] = v;
                v = other;
                shift = p;
            }
        }
        a[i as usize] = v;
        result = result * shift + v;
    }
    return result;
}`,
};

// The first row has one item. Keep adding to the inventory during
// each row, including when a newly appended count is the next query.
function inventoryAnswers(limit, prefix) {
  const output = [];
  const counts = new Map();
  let pos = 0;
  for (;;) {
    for (let i = 0; ; i++) {
      const count = counts.get(i) ?? 0;
      pos++;
      if (pos <= prefix) {
        output.push(count);
      }
      if (count >= limit) {
        return [...output, pos, count].join(' ');
      }
      counts.set(count, (counts.get(count) ?? 0) + 1);
      if (!count) {
        break;
      }
    }
  }
}
const requests = [
  [1000, 100],
  [5, 4],
  [1, 1],
];
const inventory = {
  pageid: 18628,
  revision: 419493,
  name: 'inventory',
  inputs: requests,
  expected: requests.map(([limit, prefix]) => inventoryAnswers(limit, prefix)),
  javascript: `function inventory(limit, prefix) {
  const counts = new Array(limit + 1).fill(0);
  let result = "";
  let index = 0;
  let pos = 0;
  let value = 0;
  while (value < limit) {
    value = counts[index];
    pos++;
    if (pos <= prefix) {
      result = \`\${result}\${value} \`;
    }
    if (value < limit) {
      counts[value] += 1;
    }
    if (value === 0) {
      index = 0;
    } else {
      index++;
    }
  }
  return \`\${result}\${pos} \${value}\`;
}`,
  python: `def inventory(limit, prefix):
    freq = [0] * (limit + 1)
    output = ""
    pos = 0
    count = 0
    while count < limit:
        i = 0
        count = freq[i]
        while count < limit and count > 0:
            pos += 1
            if pos <= prefix:
                output = f"{output}{count} "
            freq[count] += 1
            i += 1
            count = freq[i]
        pos += 1
        if pos <= prefix:
            output = f"{output}{count} "
        if count == 0:
            freq[0] += 1
    return f"{output}{pos} {count}"`,
  go: `func inventory(limit int, prefix int) string {
    counts := make([]int, limit + 1)
    index := 0
    result := ""
    pos := 1
    value := counts[index]
    for value < limit {
        if pos <= prefix {
            result = fmt.Sprintf("%v%v ", result, value)
        }
        counts[value] += 1
        pos++
        index++
        if value == 0 {
            index = 0
        }
        value = counts[index]
    }
    if pos <= prefix {
        result = fmt.Sprintf("%v%v ", result, value)
    }
    return fmt.Sprintf("%v%v %v", result, pos, value)
}`,
  rust: `fn inventory(limit: i64, prefix: i64) -> String {
    let n = limit + 1;
    let mut freq = vec![0; n as usize];
    let mut i = 0;
    let mut value = 0;
    let mut pos = 0;
    let mut line = String::new();
    while value < limit {
        pos += 1;
        value = freq[i as usize];
        if pos <= prefix {
            line = format!("{}{} ", line, value);
        }
        if value < limit {
            freq[value as usize] += 1;
            if value > 0 {
                i += 1;
            } else {
                i = 0;
            }
        }
    }
    return format!("{}{} {}", line, pos, value);
}`,
};
export const numberText = [compress, expand, linear, largest, inventory];
