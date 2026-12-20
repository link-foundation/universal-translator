import { withText } from './strings.mjs';

// Postfix expressions use one-letter operands and !, & and |.
// The reference evaluates each case directly as a Boolean function.
const formulas = [
  ['ab', 'ab&', ([a, b]) => a && b],
  ['abc', 'ab|c!&', ([a, b, c]) => (a || b) && !c],
  ['abcd', 'ab&cd&|', ([a, b, c, d]) => (a && b) || (c && d)],
  ['xyz', 'xy!&x!y&|z|', ([x, y, z]) => x !== y || z],
  ['a', 'aa!|', () => true],
];
const truth = withText({
  pageid: 7988,
  revision: 419738,
  name: 'truth_table',
  inputs: formulas.map(([vars, expression]) => [vars, expression]),
  expected: formulas.map(([vars, expression, evaluate]) => {
    const inputs = Array.from({ length: 2 ** vars.length }, (_, i) =>
      i.toString(2).padStart(vars.length, '0')
    );
    return [
      `${vars} | ${expression}`,
      ...inputs.map(
        (row) => `${row} | ${Number(evaluate([...row].map((c) => c === '1')))}`
      ),
    ].join('\n');
  }),
  javascript: `function truth_table(names, expression) {
  const size = ut_scalar_length(names);
  const length = ut_scalar_length(expression);
  const stack = new Array(length).fill(0);
  const bits = new Array(size).fill(0);
  let rows = 1;
  for (let k = 0; k < size; k++) {
    rows *= 2;
  }
  let out = names + " | " + expression;
  for (let i = 0; i < rows; i++) {
    let mask = i;
    for (let j = size - 1; j >= 0; j--) {
      bits[j] = mask % 2;
      mask = Math.floor(mask / 2);
    }
    out += "\\n";
    for (let b = 0; b < size; b++) {
      out += ut_scalar_at("01", bits[b]);
    }
    let top = 0;
    for (let p = 0; p < length; p++) {
      const c = ut_scalar_at(expression, p);
      if (c === "!") {
        stack[top - 1] = 1 - stack[top - 1];
      } else if (c === "&" || c === "|") {
        top--;
        if (c === "&") {
          stack[top - 1] = stack[top - 1] * stack[top];
        } else if (stack[top] === 1) {
          stack[top - 1] = 1;
        }
      } else {
        let v = 0;
        while (ut_scalar_at(names, v) !== c) {
          v++;
        }
        stack[top] = bits[v];
        top++;
      }
    }
    out += " | ";
    out += ut_scalar_at("01", stack[0]);
  }
  return out;
}`,
  python: `def truth_table(names, expression):
    n = ut_scalar_length(names)
    m = ut_scalar_length(expression)
    stack = [0] * m
    result = names + " | " + expression
    bits = [0] * n
    more = True
    while more:
        result += "\\n"
        for k in range(n):
            result += ut_scalar_at("01", bits[k])
        size = 0
        for p in range(m):
            symbol = ut_scalar_at(expression, p)
            if symbol == "!":
                stack[size - 1] = 1 - stack[size - 1]
            elif symbol == "&":
                size -= 1
                if stack[size] == 0:
                    stack[size - 1] = 0
            elif symbol == "|":
                size -= 1
                if stack[size] == 1:
                    stack[size - 1] = 1
            else:
                for i in range(n):
                    if symbol == ut_scalar_at(names, i):
                        stack[size] = bits[i]
                size += 1
        result += " | "
        result += ut_scalar_at("01", stack[0])
        j = n - 1
        while j >= 0 and bits[j] == 1:
            bits[j] = 0
            j -= 1
        if j < 0:
            more = False
        else:
            bits[j] = 1
    return result`,
  go: `func truth_table(names string, expression string) string {
    n := ut_scalar_length(names)
    m := ut_scalar_length(expression)
    stack := make([]int, m)
    weights := make([]int, n)
    count := 1
    for i := n - 1; i >= 0; i-- {
        weights[i] = count
        count *= 2
    }
    out := names + " | " + expression
    for row := 0; row < count; row++ {
        out += "\\n"
        for k := 0; k < n; k++ {
            out += ut_scalar_at("01", (row / weights[k]) % 2)
        }
        top := 0
        for p := 0; p < m; p++ {
            token := ut_scalar_at(expression, p)
            if token == "!" {
                stack[top - 1] = 1 - stack[top - 1]
            } else if token == "&" || token == "|" {
                top--
                if token == "&" {
                    stack[top - 1] *= stack[top]
                } else if stack[top] != 0 {
                    stack[top - 1] = 1
                }
            } else {
                index := 0
                for ut_scalar_at(names, index) != token {
                    index++
                }
                stack[top] = (row / weights[index]) % 2
                top++
            }
        }
        out += " | " + ut_scalar_at("01", stack[0])
    }
    return out
}`,
  rust: `fn truth_table(names: &str, expression: &str) -> String {
    let n = ut_scalar_length(names);
    let m = ut_scalar_length(expression);
    let mut stack = vec![0; m as usize];
    let mut values = vec![0; n as usize];
    let mut out = String::from(names);
    out.push_str(" | ");
    out.push_str(expression);
    let mut rows = 1;
    for _i in 0..n {
        rows *= 2;
    }
    for row in 0..rows {
        out.push_str("\\n");
        let mut weight = rows;
        for i in 0..n {
            weight = weight / 2;
            let bit = (row / weight) % 2;
            values[i as usize] = bit;
            out.push_str(&ut_scalar_at("01", bit));
        }
        let mut top = 0;
        for p in 0..m {
            let op = ut_scalar_at(expression, p);
            if op == "!" {
                stack[(top - 1) as usize] = 1 - stack[(top - 1) as usize];
            } else if op == "&" || op == "|" {
                top -= 1;
                let right = stack[top as usize];
                if op == "&" {
                    stack[(top - 1) as usize] *= right;
                } else if right == 1 {
                    stack[(top - 1) as usize] = 1;
                }
            } else {
                let mut k = 0;
                while ut_scalar_at(names, k) != op {
                    k += 1;
                }
                stack[top as usize] = values[k as usize];
                top += 1;
            }
        }
        out.push_str(" | ");
        out.push_str(&ut_scalar_at("01", stack[0]));
    }
    return out;
}`,
});

// Inputs are pairs of inclusive endpoints, followed by edits (positive
// to add, negative to remove). These cases edit positive values only.
// Use sorted half-open boundaries. Membership is the parity of the
// number of boundaries at or before x. Changing membership of just x
// toggles the two boundaries x and x+1, joining or splitting intervals.
const edits = [
  [[], [77, 79, 78, -77, -78, -79]],
  [
    [1, 3, 5, 5],
    [1, -4, 7, 8, 6, -7],
  ],
  [
    [1, 5, 10, 25, 27, 30],
    [26, 9, 7, -26, -9, -7],
  ],
  [
    [13, 14, 22, 22, 100999999, 101000001],
    [-101000000, 101000000, 15, -22],
  ],
];
// Independently apply each edit to inclusive pairs and coalesce overlaps.
function rangeReport([bounds, operations]) {
  let list = [];
  for (let i = 0; i < bounds.length; i += 2) {
    list.push([bounds[i], bounds[i + 1]]);
  }
  const lines = [];
  for (const op of operations) {
    const v = Math.abs(op);
    if (op < 0) {
      list = list.flatMap(([lo, hi]) =>
        v < lo || v > hi
          ? [[lo, hi]]
          : [
              [lo, v - 1],
              [v + 1, hi],
            ].filter(([a, b]) => a <= b)
      );
    } else {
      const merged = [];
      for (const [a, b] of [...list, [v, v]].sort((x, y) => x[0] - y[0])) {
        const last = merged.at(-1);
        if (last && last[1] + 1 >= a) {
          last[1] = Math.max(last[1], b);
        } else {
          merged.push([a, b]);
        }
      }
      list = merged;
    }
    lines.push(list.map((pair) => pair.join('-')).join(','));
  }
  return lines.join('\n');
}
const ranges = {
  pageid: 13091,
  revision: 420451,
  name: 'change_ranges',
  inputs: edits,
  expected: edits.map(rangeReport),
  javascript: `function change_ranges(bounds, operations) {
  const capacity = bounds.length + 2 * operations.length;
  const cuts = new Array(capacity).fill(0);
  let length = bounds.length;
  for (let i = 0; i < length; i++) {
    cuts[i] = bounds[i] + i % 2;
  }
  let out = "";
  for (let s = 0; s < operations.length; s++) {
    let v = operations[s];
    let want = 1;
    if (v < 0) {
      want = 0;
      v = -v;
    }
    let count = 0;
    while (count < length && cuts[count] <= v) {
      count++;
    }
    if (count % 2 !== want) {
      for (let x = v; x <= v + 1; x++) {
        let p = 0;
        while (p < length && cuts[p] < x) {
          p++;
        }
        if (p < length && cuts[p] === x) {
          length--;
          for (let j = p; j < length; j++) {
            cuts[j] = cuts[j + 1];
          }
        } else {
          for (let k = length; k > p; k--) {
            cuts[k] = cuts[k - 1];
          }
          length++;
          cuts[p] = x;
        }
      }
    }
    if (s > 0) {
      out += "\\n";
    }
    for (let t = 0; t < length; t += 2) {
      if (t > 0) {
        out += ",";
      }
      const low = cuts[t];
      const high = cuts[t + 1] - 1;
      out = \`\${out}\${low}-\${high}\`;
    }
  }
  return out;
}`,
  python: `def change_ranges(bounds, operations):
    n = len(bounds)
    capacity = n + 2 * len(operations)
    edges = [0] * capacity
    for index in range(n):
        edges[index] = bounds[index] + index % 2
    result = ""
    for step in range(len(operations)):
        value = operations[step]
        target = 1
        if value < 0:
            value = -value
            target = 0
        pos = n
        while pos > 0 and edges[pos - 1] > value:
            pos -= 1
        if pos % 2 != target:
            for offset in range(2):
                cut = value + 1 - offset
                i = n
                while i > 0 and edges[i - 1] > cut:
                    i -= 1
                if i > 0 and edges[i - 1] == cut:
                    for j in range(i, n):
                        edges[j - 1] = edges[j]
                    n -= 1
                else:
                    k = n
                    while k > i:
                        edges[k] = edges[k - 1]
                        k -= 1
                    edges[i] = cut
                    n += 1
        if step > 0:
            result += "\\n"
        for p in range(n // 2):
            if p > 0:
                result += ","
            start = edges[2 * p]
            end = edges[2 * p + 1] - 1
            result = f"{result}{start}-{end}"
    return result`,
  go: `func change_ranges(bounds []int, operations []int) string {
    n := len(bounds)
    edges := make([]int, n + 2 * len(operations))
    for k := 0; k < n; k++ {
        edges[k] = bounds[k] + k % 2
    }
    out := ""
    for step := 0; step < len(operations); step++ {
        value := operations[step]
        remove := value < 0
        if remove {
            value = -value
        }
        inside := false
        for p := 0; p < n; p += 2 {
            if edges[p] <= value && value < edges[p + 1] {
                inside = true
            }
        }
        if inside == remove {
            for x := value; x <= value + 1; x++ {
                low := 0
                high := n
                for low < high {
                    mid := (low + high) / 2
                    if edges[mid] < x {
                        low = mid + 1
                    } else {
                        high = mid
                    }
                }
                if low < n && edges[low] == x {
                    for j := low + 1; j < n; j++ {
                        edges[j - 1] = edges[j]
                    }
                    n--
                } else {
                    for t := n; t > low; t-- {
                        edges[t] = edges[t - 1]
                    }
                    edges[low] = x
                    n++
                }
            }
        }
        if step > 0 {
            out += "\\n"
        }
        for r := 0; r < n; r += 2 {
            if r > 0 {
                out += ","
            }
            a := edges[r]
            b := edges[r + 1] - 1
            out = fmt.Sprintf("%v%v-%v", out, a, b)
        }
    }
    return out
}`,
  rust: `fn change_ranges(bounds: Vec<i64>, operations: Vec<i64>) -> String {
    let mut n = bounds.len() as i64;
    let size = operations.len() as i64;
    let capacity = n + 2 * size;
    let mut cuts = vec![0; capacity as usize];
    for i in 0..n {
        cuts[i as usize] = bounds[i as usize] + i % 2;
    }
    let mut result = String::new();
    for step in 0..size {
        let mut v = operations[step as usize];
        let mut target = 1;
        if v < 0 {
            v = -v;
            target = 0;
        }
        let mut count = 0;
        for i in 0..n {
            if cuts[i as usize] <= v {
                count += 1;
            }
        }
        if count % 2 != target {
            for offset in 0..2 {
                let edge = v + offset;
                let mut pos = 0;
                while pos < n && cuts[pos as usize] < edge {
                    pos += 1;
                }
                if pos < n && cuts[pos as usize] == edge {
                    n -= 1;
                    while pos < n {
                        cuts[pos as usize] = cuts[(pos + 1) as usize];
                        pos += 1;
                    }
                } else {
                    let mut j = n;
                    while j > pos {
                        cuts[j as usize] = cuts[(j - 1) as usize];
                        j -= 1;
                    }
                    cuts[pos as usize] = edge;
                    n += 1;
                }
            }
        }
        if step > 0 {
            result.push_str("\\n");
        }
        for t in 0..n / 2 {
            if t > 0 {
                result.push_str(",");
            }
            let a = cuts[(2 * t) as usize];
            let b = cuts[(2 * t + 1) as usize] - 1;
            result = format!("{}{}-{}", result, a, b);
        }
    }
    return result;
}`,
};
export const expressionTables = [truth, ranges];
