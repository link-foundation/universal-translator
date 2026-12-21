import assert from 'node:assert/strict';

// Oracle: expand whole paths by depth, keeping the first occurrence of each
// exponent. Check the worked example before using this for the larger rows.
function chain(n) {
  if (!n) {
    return [0];
  }
  const seen = new Set([1]);
  const paths = [[1]];
  for (const path of paths) {
    const parent = path.at(-1);
    if (parent === n) {
      return path;
    }
    for (const addend of path) {
      const next = parent + addend;
      if (next <= n && !seen.has(next)) {
        seen.add(next);
        paths.push([...path, next]);
      }
    }
  }
  throw new Error('Unreachable power');
}

assert.deepEqual(chain(43), [1, 2, 3, 5, 10, 20, 40, 43]);

// Store finite decimals as unsigned digits, number of places, and sign.
// A finite decimal raised to n has at most n times its original precision.
const rows = [
  ...Array.from({ length: 18 }, (_, n) => ['2', n]),
  ['3', 191],
  ['1.1', 81],
  ['-2', 43],
  ['-0.007', 4],
  ['-12.5', 3],
  ['0', 7],
  ['98765432109876543210', 17],
  ['0.000123', 1],
];
function parts(value) {
  const [whole, fraction = ''] = value.replace('-', '').split('.');
  return [whole + fraction, fraction.length, Number(value.startsWith('-'))];
}
function expected([value, n]) {
  const [digits, places, negative] = parts(value);
  const point = places * n;
  const sign = negative && n % 2 ? '-' : '';
  const result = (BigInt(digits) ** BigInt(n))
    .toString()
    .padStart(point + 1, '0');
  const decimal = point
    ? `${result.slice(0, -point)}.${result.slice(-point)}`
    : result;
  return `${chain(n).join(' ')} = ${sign}${decimal}`;
}

export const powerTree = {
  pageid: 10656,
  revision: 418201,
  name: 'powerchain',
  inputs: rows.map(([value, n]) => {
    const [digits, places, negative] = parts(value);
    return [Array.from(digits, Number).reverse(), places, negative, n];
  }),
  expected: rows.map(expected),
  javascript: `function powerchain(base, places, negative, n) {
  if (n === 0) {
    return "0 = 1";
  }
  const parent = new Array(n + 1).fill(0);
  const queue = new Array(n + 1).fill(0);
  const path = new Array(n + 1).fill(0);
  queue[0] = 1;
  let head = 0;
  let tail = 1;
  let depth = 0;
  while (head < tail) {
    const here = queue[head];
    head += 1;
    depth = 0;
    let node = here;
    while (node > 0) {
      path[depth] = node;
      depth += 1;
      node = parent[node];
    }
    if (here === n) {
      break;
    }
    for (let k = 0; k < depth; k++) {
      const child = here + path[depth - k - 1];
      if (child <= n && parent[child] === 0) {
        queue[tail] = child;
        tail += 1;
        parent[child] = here;
      }
    }
  }
  const width = base.length;
  const stride = width * n + 1;
  const digits = new Array(depth * stride).fill(0);
  const offset = new Array(n + 1).fill(0);
  for (let k = 0; k < width; k++) {
    digits[k] = base[k];
  }
  let out = "1";
  for (let step = 1; step < depth; step++) {
    const power = path[depth - step - 1];
    out = \`\${out} \${power}\`;
    const left = parent[power];
    const right = power - left;
    const dest = step * stride;
    offset[power] = dest;
    for (let i = 0; i < width * left; i++) {
      let carry = 0;
      for (let j = 0; j < width * right; j++) {
        const product = digits[dest + i + j] + carry + digits[offset[left] + i] * digits[offset[right] + j];
        digits[dest + i + j] = product % 10;
        carry = Math.floor(product / 10);
      }
      digits[dest + i + width * right] = carry;
    }
  }
  out += " = ";
  if (negative === 1 && n % 2 === 1) {
    out += "-";
  }
  let pos = stride - 1;
  while (pos > n * places && digits[offset[n] + pos] === 0) {
    pos -= 1;
  }
  while (pos >= 0) {
    out = \`\${out}\${digits[offset[n] + pos]}\`;
    if (pos > 0 && pos === places * n) {
      out += ".";
    }
    pos -= 1;
  }
  return out;
}`,
  python: `def powerchain(base, places, negative, n):
    if n == 0:
        return "0 = 1"
    parent = [0] * (n + 1)
    queue = [0] * (n + 1)
    path = [0] * (n + 1)
    queue[0] = 1
    head = 0
    tail = 1
    depth = 0
    while head < tail:
        here = queue[head]
        head += 1
        depth = 0
        node = here
        while node > 0:
            path[depth] = node
            depth += 1
            node = parent[node]
        if here == n:
            break
        for k in range(0, depth):
            child = here + path[depth - k - 1]
            if child <= n and parent[child] == 0:
                queue[tail] = child
                tail += 1
                parent[child] = here
    width = len(base)
    stride = width * n + 1
    digits = [0] * (depth * stride)
    offset = [0] * (n + 1)
    for k in range(0, width):
        digits[k] = base[k]
    out = "1"
    for step in range(1, depth):
        power = path[depth - step - 1]
        out = f"{out} {power}"
        left = parent[power]
        right = power - left
        dest = step * stride
        offset[power] = dest
        for i in range(0, width * left):
            carry = 0
            for j in range(0, width * right):
                product = digits[dest + i + j] + carry + digits[offset[left] + i] * digits[offset[right] + j]
                digits[dest + i + j] = product % 10
                carry = product // 10
            digits[dest + i + width * right] = carry
    out += " = "
    if negative == 1 and n % 2 == 1:
        out += "-"
    pos = stride - 1
    while pos > n * places and digits[offset[n] + pos] == 0:
        pos -= 1
    while pos >= 0:
        out = f"{out}{digits[offset[n] + pos]}"
        if pos > 0 and pos == places * n:
            out += "."
        pos -= 1
    return out`,
  go: `func powerchain(base []int, places int, negative int, n int) string {
  if n == 0 {
    return "0 = 1"
  }
  parent := make([]int, n + 1)
  queue := make([]int, n + 1)
  path := make([]int, n + 1)
  queue[0] = 1
  head := 0
  tail := 1
  depth := 0
  for head < tail {
    here := queue[head]
    head += 1
    depth = 0
    node := here
    for node > 0 {
      path[depth] = node
      depth += 1
      node = parent[node]
    }
    if here == n {
      break
    }
    for k := 0; k < depth; k++ {
      child := here + path[depth - k - 1]
      if child <= n && parent[child] == 0 {
        queue[tail] = child
        tail += 1
        parent[child] = here
      }
    }
  }
  width := len(base)
  stride := width * n + 1
  digits := make([]int, depth * stride)
  offset := make([]int, n + 1)
  for k := 0; k < width; k++ {
    digits[k] = base[k]
  }
  out := "1"
  for step := 1; step < depth; step++ {
    power := path[depth - step - 1]
    out = fmt.Sprintf("%v %v", out, power)
    left := parent[power]
    right := power - left
    dest := step * stride
    offset[power] = dest
    for i := 0; i < width * left; i++ {
      carry := 0
      for j := 0; j < width * right; j++ {
        product := digits[dest + i + j] + carry + digits[offset[left] + i] * digits[offset[right] + j]
        digits[dest + i + j] = product % 10
        carry = product / 10
      }
      digits[dest + i + width * right] = carry
    }
  }
  out += " = "
  if negative == 1 && n % 2 == 1 {
    out += "-"
  }
  pos := stride - 1
  for pos > n * places && digits[offset[n] + pos] == 0 {
    pos -= 1
  }
  for pos >= 0 {
    out = fmt.Sprintf("%v%v", out, digits[offset[n] + pos])
    if pos > 0 && pos == places * n {
      out += "."
    }
    pos -= 1
  }
  return out
}`,
  rust: `fn powerchain(base: Vec<i64>, places: i64, negative: i64, n: i64) -> String {
  if n == 0 {
    return String::from("0 = 1");
  }
  let mut parent = vec![0; (n + 1) as usize];
  let mut queue = vec![0; (n + 1) as usize];
  let mut path = vec![0; (n + 1) as usize];
  queue[0] = 1;
  let mut head = 0;
  let mut tail = 1;
  let mut depth = 0;
  while head < tail {
    let here = queue[head as usize];
    head += 1;
    depth = 0;
    let mut node = here;
    while node > 0 {
      path[depth as usize] = node;
      depth += 1;
      node = parent[node as usize];
    }
    if here == n {
      break;
    }
    for k in 0..depth {
      let child = here + path[(depth - k - 1) as usize];
      if child <= n && parent[child as usize] == 0 {
        queue[tail as usize] = child;
        tail += 1;
        parent[child as usize] = here;
      }
    }
  }
  let width = base.len() as i64;
  let stride = width * n + 1;
  let mut digits = vec![0; (depth * stride) as usize];
  let mut offset = vec![0; (n + 1) as usize];
  for k in 0..width {
    digits[k as usize] = base[k as usize];
  }
  let mut out = String::from("1");
  for step in 1..depth {
    let power = path[(depth - step - 1) as usize];
    out = format!("{} {}", out, power);
    let left = parent[power as usize];
    let right = power - left;
    let dest = step * stride;
    offset[power as usize] = dest;
    for i in 0..width * left {
      let mut carry = 0;
      for j in 0..width * right {
        let product = digits[(dest + i + j) as usize] + carry + digits[(offset[left as usize] + i) as usize] * digits[(offset[right as usize] + j) as usize];
        digits[(dest + i + j) as usize] = product % 10;
        carry = product / 10;
      }
      digits[(dest + i + width * right) as usize] = carry;
    }
  }
  out.push_str(" = ");
  if negative == 1 && n % 2 == 1 {
    out.push_str("-");
  }
  let mut pos = stride - 1;
  while pos > n * places && digits[(offset[n as usize] + pos) as usize] == 0 {
    pos -= 1;
  }
  while pos >= 0 {
    out = format!("{}{}", out, digits[(offset[n as usize] + pos) as usize]);
    if pos > 0 && pos == places * n {
      out.push_str(".");
    }
    pos -= 1;
  }
  return out;
}`,
};
