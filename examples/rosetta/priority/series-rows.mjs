const show = {
  javascript: `  let out = "";
  for (let k = 0; k < n; k++) {
    if (k > 0) {
      out += " ";
    }
    out = \`\${out}\${values[k]}\`;
  }
  return out;`,
  python: `    out = ""
    for k in range(n):
        if k > 0:
            out += " "
        out = f"{out}{values[k]}"
    return out`,
  go: `    out := ""
    for k := 0; k < n; k++ {
        if k > 0 {
            out += " "
        }
        out = fmt.Sprintf("%v%v", out, values[k])
    }
    return out`,
  rust: `    let mut out = String::new();
    for k in 0..n {
        if k > 0 {
            out.push_str(" ");
        }
        out = format!("{}{}", out, values[k as usize]);
    }
    return out;`,
};

const seeds = [
  [[1, 1], 10],
  [[1, 1, 2], 10],
  [[1, 1, 2, 4], 10],
  [[2, 1], 10],
  [[1, 3, -2], 14],
  [[3, 4], 1],
  [[1, 1], 0],
];
function recurrence(initial, n, offset) {
  const values = [...initial];
  const width = values.length - offset;
  while (values.length < n) {
    const window = values.slice(-(width + offset), values.length - offset);
    values.push(window.reduce((a, b) => a + b, 0));
  }
  return values.slice(0, n).join(' ');
}
const fibonacci = {
  pageid: 8727,
  revision: 419045,
  name: 'fibonacci',
  inputs: seeds,
  expected: seeds.map(([seed, n]) => recurrence(seed, n, 0)),
  javascript: `function fibonacci(seed, n) {
  const values = new Array(n).fill(0);
  let total = 0;
  for (let i = 0; i < n; i++) {
    if (i < seed.length) {
      values[i] = seed[i];
    } else {
      values[i] = total;
      total -= values[i - seed.length];
    }
    total += values[i];
  }
${show.javascript}
}`,
  python: `def fibonacci(seed, n):
    width = len(seed)
    values = [0] * n
    for i in range(n):
        if i < width:
            values[i] = seed[i]
        else:
            for j in range(i - width, i):
                values[i] += values[j]
${show.python}`,
  go: `func fibonacci(seed []int, n int) string {
    values := make([]int, n)
    width := len(seed)
    for i := 0; i < n; i++ {
        if i < width {
            values[i] = seed[i]
        } else {
            v := 0
            for j := 1; j <= width; j++ {
                v += values[i - j]
            }
            values[i] = v
        }
    }
${show.go}
}`,
  rust: `fn fibonacci(seed: Vec<i64>, n: i64) -> String {
    let mut values = vec![0; n as usize];
    let size = seed.len() as i64;
    let mut window = 0;
    for i in 0..n {
        if i >= size {
            values[i as usize] = window;
            window -= values[(i - size) as usize];
        } else {
            values[i as usize] = seed[i as usize];
        }
        window += values[i as usize];
    }
${show.rust}
}`,
};

// Keep the first order+1 entries from the preceding row. An equivalent
// recurrence uses zeroes at negative indices when only a prefix is known.
const ranges = [
  [8, 15],
  [2, 4],
  [4, 2],
  [5, 18],
];
function padovanRows(max, n) {
  const result = [];
  for (let order = 2; order <= max; order++) {
    const a = [1, 1, 1];
    while (a.length < n) {
      a.push(
        a
          .slice(Math.max(0, a.length - order - 1), -1)
          .reduce((x, y) => x + y, 0)
      );
    }
    result.push(a.slice(0, n).join(' '));
  }
  return result.join('\n');
}
const padovan = {
  pageid: 13483,
  revision: 418333,
  name: 'padovan',
  inputs: ranges,
  expected: ranges.map(([max, n]) => padovanRows(max, n)),
  javascript: `function padovan(limit, n) {
  const values = new Array(n).fill(1);
  let output = "";
  for (let order = 2; order <= limit; order++) {
    for (let i = order + 1; i < n; i++) {
      let total = 0;
      for (let j = 2; j <= order + 1; j++) {
        total += values[i - j];
      }
      values[i] = total;
    }
    if (order > 2) {
      output += "\\n";
    }
    for (let k = 0; k < n; k++) {
      if (k > 0) {
        output += " ";
      }
      output = \`\${output}\${values[k]}\`;
    }
  }
  return output;
}`,
  python: `def padovan(limit, n):
    values = [1] * n
    result = ""
    for order in range(2, limit + 1):
        if order > 2:
            result += "\\n"
        for i in range(n):
            if i > order:
                values[i] = 0
                for j in range(i - order - 1, i - 1):
                    values[i] += values[j]
            if i > 0:
                result += " "
            result = f"{result}{values[i]}"
    return result`,
  go: `func padovan(limit int, n int) string {
    values := make([]int, n)
    output := ""
    for i := 0; i < n; i++ {
        values[i] = 1
    }
    for order := 2; order <= limit; order++ {
        if order > 2 {
            output += "\\n"
        }
        for pos := 0; pos < n; pos++ {
            if pos > order {
                v := 0
                for j := 0; j < order; j++ {
                    v += values[pos - j - 2]
                }
                values[pos] = v
            }
            if pos > 0 {
                output += " "
            }
            output = fmt.Sprintf("%v%v", output, values[pos])
        }
    }
    return output
}`,
  rust: `fn padovan(limit: i64, n: i64) -> String {
    let mut values = vec![1; n as usize];
    let mut line = String::new();
    for order in 2..limit + 1 {
        for i in order + 1..n {
            let mut sum = 0;
            for j in i - order - 1..i - 1 {
                sum += values[j as usize];
            }
            values[i as usize] = sum;
        }
        if order > 2 {
            line.push_str("\\n");
        }
        for k in 0..n {
            if k > 0 {
                line.push_str(" ");
            }
            line = format!("{}{}", line, values[k as usize]);
        }
    }
    return line;
}`,
};

// Construct reference rows by tiling the previous order. The native
// programs instead test for simultaneous middle digits in base three.
function tile(order) {
  if (!order) {
    return ['#'];
  }
  const rows = tile(order - 1);
  const whole = rows.map((s) => s.repeat(3));
  const middle = rows.map((s) => s + ' '.repeat(s.length) + s);
  return [...whole, ...middle, ...whole];
}
const orders = [3, 0, 1, 2];
const carpet = {
  pageid: 1090,
  revision: 419226,
  name: 'carpet',
  inputs: orders.map((n) => [n]),
  expected: orders.map((n) => tile(n).join('\n')),
  javascript: `function carpet(order) {
  let n = 1;
  for (let k = 0; k < order; k++) {
    n *= 3;
  }
  let out = "";
  for (let row = 0; row < n; row++) {
    if (row > 0) {
      out += "\\n";
    }
    for (let col = 0; col < n; col++) {
      let x = col;
      let y = row;
      let c = "#";
      while (x > 0 && y > 0) {
        if (x % 3 === 1 && y % 3 === 1) {
          c = " ";
        }
        x = Math.floor(x / 3);
        y = Math.floor(y / 3);
      }
      out += c;
    }
  }
  return out;
}`,
  python: `def carpet(order):
    size = 1
    for level in range(order):
        size *= 3
    output = ""
    for y in range(size):
        if y != 0:
            output += "\\n"
        for x in range(size):
            span = size
            c = "#"
            while span > 1:
                span = span // 3
                if (y // span) % 3 == 1 and (x // span) % 3 == 1:
                    c = " "
            output += c
    return output`,
  go: `func carpet(order int) string {
    n := 1
    for i := 0; i < order; i++ {
        n *= 3
    }
    result := ""
    for row := 0; row < n; row++ {
        if row > 0 {
            result += "\\n"
        }
        for col := 0; col < n; col++ {
            p := 1
            ch := "#"
            for p < n {
                if row / p % 3 == 1 && col / p % 3 == 1 {
                    ch = " "
                }
                p *= 3
            }
            result += ch
        }
    }
    return result
}`,
  rust: `fn carpet(order: i64) -> String {
    let mut size = 1;
    let mut level = 0;
    while level < order {
        size *= 3;
        level += 1;
    }
    let mut out = String::new();
    for row in 0..size {
        if row > 0 {
            out.push_str("\\n");
        }
        for col in 0..size {
            let mut x = col;
            let mut y = row;
            let mut blank = 0;
            while x > 0 && y > 0 {
                if x % 3 == 1 && y % 3 == 1 {
                    blank = 1;
                }
                x = x / 3;
                y = y / 3;
            }
            if blank == 1 {
                out.push_str(" ");
            } else {
                out.push_str("#");
            }
        }
    }
    return out;
}`,
};

// Verify the shortest move lists by simulating an iterative solution.
// Disks are numbered with the smallest disk first.
function moves(n) {
  const rods = [[], [], []];
  for (let i = n; i > 0; i--) {
    rods[0].push(i);
  }
  const plan = [];
  const target = n % 2 ? 2 : 1;
  for (let i = 0; i < 2 ** n - 1; i++) {
    let [from, to] = [
      [0, target],
      [0, 3 - target],
      [target, 3 - target],
    ][i % 3];
    if ((rods[from].at(-1) ?? Infinity) > (rods[to].at(-1) ?? Infinity)) {
      [from, to] = [to, from];
    }
    const disk = rods[from].pop();
    rods[to].push(disk);
    plan.push([disk, from + 1, to + 1].join(' '));
  }
  return plan.join('\n');
}
const hanoi = {
  pageid: 250,
  revision: 420286,
  name: 'hanoi',
  inputs: [0, 1, 2, 3, 4, 5].map((n) => [n, 1, 3, 2]),
  expected: [0, 1, 2, 3, 4, 5].map(moves),
  javascript: `function hanoi(n, src, dest, aux) {
  if (n === 0) {
    return "";
  }
  let output = "";
  if (n > 1) {
    output += hanoi(n - 1, src, aux, dest);
    output += "\\n";
  }
  output = \`\${output}\${n} \${src} \${dest}\`;
  if (n > 1) {
    output += "\\n";
    output += hanoi(n - 1, aux, dest, src);
  }
  return output;
}`,
  python: `def hanoi(n, src, dest, aux):
    if n == 0:
        return ""
    move = f"{n} {src} {dest}"
    if n == 1:
        return move
    first = hanoi(n - 1, src, aux, dest)
    last = hanoi(n - 1, aux, dest, src)
    return f"{first}\\n{move}\\n{last}"`,
  go: `func hanoi(n int, src int, dest int, aux int) string {
    if n == 0 {
        return ""
    }
    out := fmt.Sprintf("%v %v %v", n, src, dest)
    if n > 1 {
        before := hanoi(n - 1, src, aux, dest)
        after := hanoi(n - 1, aux, dest, src)
        out = fmt.Sprintf("%v\\n%v\\n%v", before, out, after)
    }
    return out
}`,
  rust: `fn hanoi(n: i64, src: i64, dest: i64, aux: i64) -> String {
    if n == 0 {
        return String::new();
    }
    let mut line = String::new();
    if n > 1 {
        line.push_str(&hanoi(n - 1, src, aux, dest));
        line.push_str("\\n");
    }
    line = format!("{}{} {} {}", line, n, src, dest);
    if n > 1 {
        line.push_str("\\n");
        line.push_str(&hanoi(n - 1, aux, dest, src));
    }
    return line;
}`,
};
export const seriesRows = [fibonacci, padovan, carpet, hanoi];
