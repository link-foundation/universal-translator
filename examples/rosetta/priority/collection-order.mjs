import { withText } from './strings.mjs';

// Store heterogeneous nested lists as indexed trees. A first-child
// index of -1 denotes an empty list and -2 denotes a scalar. Allocate
// in breadth-first order so scanning the values cannot flatten the tree.
const nested = [
  [[1], 2, [[3, 4], 5], [[[]]], [[[6]]], 7, 8, []],
  [],
  [[], [[]]],
  [[0, -2], 1, [-1, [12]]],
  [[[[[9]]]], 3],
];
function tree(root) {
  const nodes = [root],
    child = [],
    next = [-1],
    values = [];
  for (let i = 0; i < nodes.length; i++) {
    const item = nodes[i];
    values.push(Array.isArray(item) ? 0 : item);
    child.push(Array.isArray(item) ? (item.length ? nodes.length : -1) : -2);
    if (Array.isArray(item)) {
      item.forEach((v, j) => {
        nodes.push(v);
        next.push(j + 1 === item.length ? -1 : nodes.length);
      });
    }
  }
  return [child, next, values];
}
const flatten = {
  pageid: 2564,
  revision: 418146,
  name: 'flatten',
  inputs: nested.map(tree),
  expected: nested.map((row) => `[${row.flat(Infinity).join(', ')}]`),
  javascript: `function flatten(child, next, values) {
  const stack = new Array(values.length).fill(0);
  let top = 1;
  let result = "[";
  let emitted = 0;
  while (top > 0) {
    top--;
    const node = stack[top];
    if (next[node] >= 0) {
      stack[top] = next[node];
      top++;
    }
    if (child[node] >= 0) {
      stack[top] = child[node];
      top++;
    } else if (child[node] === -2) {
      if (emitted > 0) {
        result += ", ";
      }
      result = \`\${result}\${values[node]}\`;
      emitted++;
    }
  }
  return result + "]";
}`,
  python: `def flatten(child, sibling, values):
    resume = [0] * len(child)
    depth = 0
    node = 0
    result = "["
    while node != -1:
        if child[node] >= 0:
            resume[depth] = sibling[node]
            depth += 1
            node = child[node]
        else:
            if child[node] == -2:
                if result != "[":
                    result += ", "
                value = values[node]
                result = f"{result}{value}"
            node = sibling[node]
            while node == -1 and depth > 0:
                depth -= 1
                node = resume[depth]
    return result + "]"`,
  go: `func flatten(child []int, next []int, values []int) string {
    stack := make([]int, len(child))
    size := 1
    out := "["
    for size > 0 {
        size--
        i := stack[size]
        for i >= 0 {
            if child[i] == -2 {
                if out != "[" {
                    out += ", "
                }
                v := values[i]
                out = fmt.Sprintf("%v%v", out, v)
                i = next[i]
            } else {
                if next[i] >= 0 {
                    stack[size] = next[i]
                    size++
                }
                i = child[i]
            }
        }
    }
    return out + "]"
}`,
  rust: `fn flatten(child: Vec<i64>, sibling: Vec<i64>, values: Vec<i64>) -> String {
    let n = values.len() as i64;
    let mut stack = vec![0; n as usize];
    let mut size = 1;
    let mut result = String::from("[");
    while size > 0 {
        size -= 1;
        let i = stack[size as usize];
        let right = sibling[i as usize];
        let first = child[i as usize];
        if right >= 0 {
            stack[size as usize] = right;
            size += 1;
        }
        if first == -2 {
            if result != "[" {
                result.push_str(", ");
            }
            result = format!("{}{}", result, values[i as usize]);
        }
        if first >= 0 {
            stack[size as usize] = first;
            size += 1;
        }
    }
    result.push_str("]");
    return result;
}`,
};

// Label items 10 and 11 as A and B. Draw four distinct ranks once
// per fixture generation with a reproducible Park-Miller stream.
// The bound is 12! here. A sample from 144! would need big integers
// and a larger alphabet, with storage for previously drawn ranks.
function draws() {
  const ranks = new Set();
  let state = 123456;
  while (ranks.size < 4) {
    state = (state * 16807) % 2147483647;
    if (state <= 4 * 479001600) {
      ranks.add((state - 1) % 479001600);
    }
  }
  return [...ranks];
}
const trials = [
  ...Array.from({ length: 6 }, (_, r) => [3, r]),
  ...[0, 17, 23].map((r) => [4, r]),
  ...draws().map((r) => [12, r]),
];
const ranking = withText({
  pageid: 9041,
  revision: 418680,
  name: 'rank_roundtrip',
  inputs: trials,
  expected: trials.map(([n, rank]) => {
    let rest = rank;
    const digits = [];
    for (let base = 1; base <= n; base++) {
      digits.unshift(rest % base);
      rest = Math.floor(rest / base);
    }
    const pool = [...'0123456789AB'];
    return `${digits.map((i) => pool.splice(i, 1)[0]).join('')} ${rank}`;
  }),
  javascript: `function unrank(n, rank) {
  const values = new Array(n).fill(0);
  let block = 1;
  for (let i = 0; i < n; i++) {
    values[i] = i;
    block *= i + 1;
  }
  let rest = rank;
  let out = "";
  for (let size = n; size > 0; size--) {
    block = Math.floor(block / size);
    const choice = Math.floor(rest / block);
    rest = rest % block;
    out += ut_scalar_at("0123456789AB", values[choice]);
    for (let k = choice; k < size - 1; k++) {
      values[k] = values[k + 1];
    }
  }
  return out;
}

function rank_order(text) {
  let rank = 0;
  const n = ut_scalar_length(text);
  for (let i = 0; i < n; i++) {
    rank *= n - i;
    for (let j = i + 1; j < n; j++) {
      if (ut_scalar_compare(ut_scalar_at(text, j), ut_scalar_at(text, i)) < 0) {
        rank++;
      }
    }
  }
  return rank;
}

function rank_roundtrip(n, rank) {
  const order = unrank(n, rank);
  const inverse = rank_order(order);
  return \`\${order} \${inverse}\`;
}`,
  python: `def unrank(n, index):
    digits = [0] * n
    rest = index
    for base in range(1, n + 1):
        digits[n - base] = rest % base
        rest = rest // base
    pool = ut_scalar_slice("0123456789AB", 0, n)
    result = ""
    for i in range(n):
        pos = digits[i]
        result += ut_scalar_at(pool, pos)
        pool = ut_scalar_slice(pool, 0, pos) + ut_scalar_slice(pool, pos + 1, n - i)
    return result

def rank_order(text):
    rank = 0
    weight = 1
    n = ut_scalar_length(text)
    for k in range(1, n + 1):
        i = n - k
        for j in range(i + 1, n):
            if ut_scalar_compare(ut_scalar_at(text, i), ut_scalar_at(text, j)) > 0:
                rank += weight
        weight *= k
    return rank

def rank_roundtrip(n, rank):
    order = unrank(n, rank)
    inverse = rank_order(order)
    return f"{order} {inverse}"`,
  go: `func unrank(n int, index int) string {
    used := make([]int, n)
    block := 1
    for i := 1; i <= n; i++ {
        block *= i
    }
    out := ""
    for left := n; left > 0; left-- {
        block = block / left
        skip := index / block
        index = index % block
        j := 0
        for skip > 0 || used[j] != 0 {
            if used[j] == 0 {
                skip--
            }
            j++
        }
        used[j] = 1
        out += ut_scalar_at("0123456789AB", j)
    }
    return out
}

func rank_order(order string) int {
    n := ut_scalar_length(order)
    rank := 0
    for i := 0; i < n; i++ {
        count := 0
        c := ut_scalar_at(order, i)
        for j := i + 1; j < n; j++ {
            if ut_scalar_compare(ut_scalar_at(order, j), c) < 0 {
                count++
            }
        }
        rank = rank * (n - i) + count
    }
    return rank
}

func rank_roundtrip(n int, rank int) string {
    order := unrank(n, rank)
    inverse := rank_order(order)
    return fmt.Sprintf("%v %v", order, inverse)
}`,
  rust: `fn unrank(n: i64, rank: i64) -> String {
    let mut order = vec![0; n as usize];
    let mut rest = rank;
    for width in 1..n + 1 {
        let v = rest % width;
        rest = rest / width;
        let pos = n - width;
        for i in pos + 1..n {
            if order[i as usize] >= v {
                order[i as usize] += 1;
            }
        }
        order[pos as usize] = v;
    }
    let mut text = String::new();
    for k in 0..n {
        text.push_str(&ut_scalar_at("0123456789AB", order[k as usize]));
    }
    return text;
}

fn rank_order(text: &str) -> i64 {
    let n = ut_scalar_length(text);
    let mut value = 0;
    for i in 0..n {
        value *= n - i;
        let symbol = ut_scalar_at(text, i);
        for j in i + 1..n {
            if ut_scalar_compare(&symbol, &ut_scalar_at(text, j)) > 0 {
                value += 1;
            }
        }
    }
    return value;
}

fn rank_roundtrip(n: i64, rank: i64) -> String {
    let order = unrank(n, rank);
    let inverse = rank_order(&order);
    return format!("{} {}", order, inverse);
}`,
});

function subfactorial(n) {
  let value = 0;
  let term = 1;
  for (let k = n; k >= 0; k--) {
    value += (k % 2 === 0 ? 1 : -1) * term;
    term *= k;
  }
  return value;
}
function permutations(seq) {
  if (!seq.length) {
    return [''];
  }
  return seq.flatMap((c) =>
    permutations(seq.filter((d) => c !== d)).map((s) => c + s)
  );
}
const fours = permutations([0, 1, 2, 3]).filter((p) =>
  [...p].every((v, i) => Number(v) !== i)
);
// The optional !20 exceeds JavaScript's safe integer precision. In all
// four implementations split at 10^9 before multiplying, so translating
// a native 64-bit implementation back to JavaScript remains exact.
const derangements = {
  pageid: 7029,
  revision: 419356,
  name: 'derangements',
  inputs: Array.from({ length: 10 }, (_, i) => [i]).concat([[10], [20]]),
  expected: Array.from({ length: 10 }, (_, n) =>
    [n, subfactorial(n), subfactorial(n), ...(n === 4 ? fours : [])].join(' ')
  ).concat(
    [10, 20].map((n) => {
      let a = 1n,
        b = 0n;
      for (let i = 2n; i <= BigInt(n); i++) {
        [a, b] = [b, (i - 1n) * (a + b)];
      }
      return b.toString();
    })
  ),
  javascript: `function subfactorial(n) {
  let value = 1;
  for (let i = 1; i <= n; i++) {
    value *= i;
    if (i % 2 === 0) {
      value++;
    } else {
      value--;
    }
  }
  return value;
}

function derangements(n) {
  if (n > 9) {
    let high = 0;
    let low = 1;
    let sign = -1;
    for (let k = 1; k <= n; k++) {
      low = low * k + sign;
      high = high * k + Math.floor(low / 1000000000);
      low = low % 1000000000;
      sign = -sign;
    }
    if (high === 0) {
      return \`\${low}\`;
    }
    let digits = \`\${high}\`;
    let place = 100000000;
    while (place > 0) {
      const digit = Math.floor(low / place) % 10;
      digits = \`\${digits}\${digit}\`;
      place = Math.floor(place / 10);
    }
    return digits;
  }
  const taken = new Array(n).fill(0);
  const choice = new Array(n + 1).fill(0);
  let count = 0;
  let row = "";
  let p = 0;
  while (p >= 0) {
    if (p === n || choice[p] === n) {
      if (p === n) {
        count++;
        if (n === 4) {
          row += " ";
          for (let i = 0; i < n; i++) {
            row = \`\${row}\${choice[i]}\`;
          }
        }
      }
      choice[p] = 0;
      p--;
      if (p >= 0) {
        taken[choice[p]] = 0;
        choice[p] += 1;
      }
    } else if (choice[p] === p || taken[choice[p]] === 1) {
      choice[p] += 1;
    } else {
      taken[choice[p]] = 1;
      p++;
    }
  }
  const exact = subfactorial(n);
  return \`\${n} \${count} \${exact}\${row}\`;
}`,
  python: `def subfactorial(n):
    if n == 0:
        return 1
    a = 1
    b = 0
    for i in range(2, n + 1):
        next_value = (i - 1) * (a + b)
        a = b
        b = next_value
    return b

def derangements(n):
    if n > 9:
        high = 0
        low = 1
        sign = -1
        for k in range(1, n + 1):
            low = low * k + sign
            high = high * k + low // 1000000000
            low = low % 1000000000
            sign = -sign
        if high == 0:
            return f"{low}"
        digits = f"{high}"
        place = 100000000
        while place > 0:
            digit = (low // place) % 10
            digits = f"{digits}{digit}"
            place = place // 10
        return digits
    used = [0] * n
    order = [0] * n
    p = 0
    value = 0
    count = 0
    row = ""
    while p >= 0:
        if p == n:
            count += 1
            if n == 4:
                row += " "
                for i in range(n):
                    item = order[i]
                    row = f"{row}{item}"
        if p == n or value == n:
            p -= 1
            if p >= 0:
                used[order[p]] = 0
                value = order[p] + 1
        elif value == p or used[value] == 1:
            value += 1
        else:
            used[value] = 1
            order[p] = value
            p += 1
            value = 0
    exact = subfactorial(n)
    return f"{n} {count} {exact}{row}"`,
  go: `func subfactorial(n int) int {
    result := 1
    sign := -1
    for k := 1; k <= n; k++ {
        result = result * k + sign
        sign = -sign
    }
    return result
}

func derangements(n int) string {
    if n > 9 {
        high := 0
        low := 1
        sign := -1
        for k := 1; k <= n; k++ {
            low = low * k + sign
            high = high * k + low / 1000000000
            low = low % 1000000000
            sign = -sign
        }
        if high == 0 {
            return fmt.Sprintf("%v", low)
        }
        digits := fmt.Sprintf("%v", high)
        place := 100000000
        for place > 0 {
            digit := low / place % 10
            digits = fmt.Sprintf("%v%v", digits, digit)
            place = place / 10
        }
        return digits
    }
    used := make([]int, n)
    next := make([]int, n + 1)
    count := 0
    row := ""
    depth := 0
    for depth >= 0 {
        if depth == n {
            count++
            if n == 4 {
                row += " "
                for i := 0; i < n; i++ {
                    d := next[i] - 1
                    row = fmt.Sprintf("%v%v", row, d)
                }
            }
        }
        if depth == n || next[depth] >= n {
            next[depth] = 0
            depth--
            if depth >= 0 {
                used[next[depth] - 1] = 0
            }
        } else {
            v := next[depth]
            next[depth] += 1
            if v != depth && used[v] == 0 {
                used[v] = 1
                depth++
            }
        }
    }
    exact := subfactorial(n)
    return fmt.Sprintf("%v %v %v%v", n, count, exact, row)
}`,
  rust: `fn subfactorial(n: i64) -> i64 {
    let mut previous = 0;
    let mut value = 1;
    for i in 1..n + 1 {
        let term = (i - 1) * (previous + value);
        previous = value;
        value = term;
    }
    return value;
}

fn derangements(n: i64) -> String {
    if n > 9 {
        let mut high = 0;
        let mut low = 1;
        let mut sign = -1;
        for k in 1..n + 1 {
            low = low * k + sign;
            high = high * k + low / 1000000000;
            low = low % 1000000000;
            sign = -sign;
        }
        if high == 0 {
            return format!("{}", low);
        }
        let mut digits = format!("{}", high);
        let mut place = 100000000;
        while place > 0 {
            let digit = (low / place) % 10;
            digits = format!("{}{}", digits, digit);
            place = place / 10;
        }
        return digits;
    }
    let mut taken = vec![0; n as usize];
    let mut items = vec![0; n as usize];
    let mut p = 0;
    let mut d = 0;
    let mut count = 0;
    let mut row = String::new();
    while p >= 0 {
        if p < n && d < n {
            if d != p && taken[d as usize] == 0 {
                items[p as usize] = d;
                taken[d as usize] = 1;
                p += 1;
                d = 0;
            } else {
                d += 1;
            }
        } else {
            if p == n {
                count += 1;
                if n == 4 {
                    row.push_str(" ");
                    for k in 0..n {
                        row = format!("{}{}", row, items[k as usize]);
                    }
                }
            }
            p -= 1;
            if p >= 0 {
                let v = items[p as usize];
                taken[v as usize] = 0;
                d = v + 1;
            }
        }
    }
    let exact = subfactorial(n);
    return format!("{} {} {}{}", n, count, exact, row);
}`,
};
export const collectionOrder = [flatten, ranking, derangements];
