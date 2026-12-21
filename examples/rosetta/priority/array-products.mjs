const power = 2n ** 64n;
const factors = [
  [power, power],
  [0n, power],
  [901000002n, 80301n],
  [999n, 9n],
  [1n, 7n],
];
const multiply = {
  pageid: 1778,
  revision: 414312,
  name: 'multiply',
  inputs: factors.map((pair) =>
    pair.map((value) => Array.from(String(value), Number))
  ),
  expected: factors.map(([a, b]) => String(a * b)),
  javascript: `function multiply(a, b) {
  const size = a.length + b.length;
  const product = new Array(size).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      product[i + j + 1] += a[i] * b[j];
    }
  }
  let end = size - 1;
  while (end > 0) {
    product[end - 1] += Math.floor(product[end] / 10);
    product[end] = product[end] % 10;
    end--;
  }
  let out = "";
  for (let k = 0; k < size; k++) {
    const digit = product[k];
    if (out !== "" || digit > 0 || k === size - 1) out = \`\${out}\${digit}\`;
  }
  return out;
}`,
  python: `def multiply(a, b):
    size = len(a) + len(b)
    product = [0] * size
    for i in range(len(a)):
        for j in range(len(b)):
            product[i + j + 1] += a[i] * b[j]
    end = size - 1
    while end > 0:
        product[end - 1] += product[end] // 10
        product[end] = product[end] % 10
        end -= 1
    out = ""
    for k in range(size):
        digit = product[k]
        if out != "" or digit > 0 or k == size - 1:
            out = f"{out}{digit}"
    return out`,
  go: `func multiply(a []int, b []int) string {
  size := len(a) + len(b)
  product := make([]int, size)
  for i := 0; i < len(a); i++ {
    for j := 0; j < len(b); j++ {
      product[i + j + 1] += a[i] * b[j]
    }
  }
  end := size - 1
  for end > 0 {
    product[end - 1] += product[end] / 10
    product[end] = product[end] % 10
    end--
  }
  out := ""
  for k := 0; k < size; k++ {
    digit := product[k]
    if out != "" || digit > 0 || k == size - 1 { out = fmt.Sprintf("%v%v", out, digit) }
  }
  return out
}`,
  rust: `fn multiply(a: Vec<i64>, b: Vec<i64>) -> String {
  let size = a.len() as i64 + b.len() as i64;
  let mut product = vec![0; size as usize];
  for i in 0..a.len() as i64 {
    for j in 0..b.len() as i64 {
      product[(i + j + 1) as usize] += a[i as usize] * b[j as usize];
    }
  }
  let mut end = size - 1;
  while end > 0 {
    let carry = product[end as usize] / 10;
    product[(end - 1) as usize] += carry;
    product[end as usize] = product[end as usize] % 10;
    end -= 1;
  }
  let mut out = String::new();
  for k in 0..size {
    let digit = product[k as usize];
    if out != "" || digit > 0 || k == size - 1 { out = format!("{}{}", out, digit); }
  }
  out
}`,
};

// Check pointwise base-three indexing against literal block substitution.
const tiles = [
  [[0, 1, 0, 1, 1, 1, 0, 1, 0], 4],
  [[1, 1, 1, 1, 0, 1, 1, 1, 1], 4],
  [[1, 0, 1, 1, 1, 1, 1, 0, 1], 4],
];
function expand([tile, n]) {
  let rows = ['#'];
  while (n-- > 0) {
    rows = rows.flatMap((row) =>
      [0, 3, 6].map((offset) =>
        [...row]
          .map((c) =>
            tile
              .slice(offset, offset + 3)
              .map((v) => (v ? c : '.'))
              .join('')
          )
          .join('')
      )
    );
  }
  return rows.join('\n');
}
const fractal = {
  pageid: 11612,
  revision: 414297,
  name: 'power',
  inputs: tiles,
  expected: tiles.map(expand),
  javascript: `function power(tile, order) {
  let side = 1;
  for (let i = 0; i < order; i++) side *= 3;
  let out = "";
  for (let y = 0; y < side; y++) {
    if (y > 0) out += "\\n";
    for (let x = 0; x < side; x++) {
      let cell = 1;
      let scale = 1;
      while (scale < side && cell > 0) {
        const row = Math.floor(y / scale) % 3;
        const col = Math.floor(x / scale) % 3;
        cell *= tile[3 * row + col];
        scale *= 3;
      }
      if (cell === 1) out += "#";
      else out += ".";
    }
  }
  return out;
}`,
  python: `def power(tile, order):
    side = 1
    for i in range(order):
        side *= 3
    out = ""
    for y in range(side):
        if y > 0:
            out += "\\n"
        for x in range(side):
            cell = 1
            scale = 1
            while scale < side and cell > 0:
                row = (y // scale) % 3
                col = (x // scale) % 3
                cell *= tile[3 * row + col]
                scale *= 3
            if cell == 1:
                out += "#"
            else:
                out += "."
    return out`,
  go: `func power(tile []int, order int) string {
  side := 1
  for i := 0; i < order; i++ { side *= 3 }
  out := ""
  for y := 0; y < side; y++ {
    if y > 0 { out += "\\n" }
    for x := 0; x < side; x++ {
      cell := 1
      scale := 1
      for scale < side && cell > 0 {
        row := (y / scale) % 3
        col := (x / scale) % 3
        cell *= tile[3 * row + col]
        scale *= 3
      }
      if cell == 1 { out += "#" } else { out += "." }
    }
  }
  return out
}`,
  rust: `fn power(tile: Vec<i64>, order: i64) -> String {
  let mut side = 1;
  for _i in 0..order { side *= 3; }
  let mut out = String::new();
  for y in 0..side {
    if y > 0 { out.push_str("\\n"); }
    for x in 0..side {
      let mut cell = 1;
      let mut scale = 1;
      while scale < side && cell > 0 {
        let row = (y / scale) % 3;
        let col = (x / scale) % 3;
        cell *= tile[(3 * row + col) as usize];
        scale *= 3;
      }
      if cell == 1 { out.push_str("#"); } else { out.push_str("."); }
    }
  }
  out
}`,
};
export const arrayProducts = [multiply, fractal];
