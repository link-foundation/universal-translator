// Flood-fill a padded bitmap independently of the programs' scanline
// label merges. Padding keeps neighbours within the allocated bitmap.
const sizes = [
  [10, 197],
  [15, 63],
  [100, 937],
  [1000, 309],
];
function count([n, seed]) {
  const stride = n + 2;
  const cells = new Uint8Array(stride * stride);
  const stack = [];
  const offsets = [1, -1, stride, -stride];
  let total = 0;
  for (let trial = 0; trial < 5; trial++) {
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= n; j++) {
        seed = (seed * 48271) % 2147483647;
        cells[stride * i + j] = Number(seed / 2147483647 < 0.5);
      }
    }
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) {
        continue;
      }
      total++;
      cells[i] = 0;
      stack.push(i);
      while (stack.length) {
        const k = stack.pop();
        for (const offset of offsets) {
          const j = k + offset;
          if (cells[j]) {
            cells[j] = 0;
            stack.push(j);
          }
        }
      }
    }
  }
  return `${n} ${total}/${5 * n * n}`;
}
const clusters = {
  pageid: 9685,
  revision: 414390,
  name: 'density',
  inputs: sizes,
  expected: sizes.map(count),
  javascript: `function density(n, seed) {
  const size = n * n;
  const parent = new Array(size + 1).fill(0);
  let total = 0;
  for (let t = 0; t < 5; t++) {
    for (let i = 1; i < size + 1; i++) {
      seed = seed * 48271 % 2147483647;
      parent[i] = 0;
      if (seed < 1073741824) {
        let left = 0;
        let above = 0;
        if ((i - 1) % n !== 0) left = parent[i - 1];
        if (i > n) above = parent[i - n];
        while (parent[left] !== left) left = parent[left];
        while (parent[above] !== above) above = parent[above];
        if (left === 0 && above === 0) {
          parent[i] = i;
          total++;
        } else if (left === 0) {
          parent[i] = above;
        } else {
          parent[i] = left;
          if (above !== 0 && above !== left) {
            parent[above] = left;
            total--;
          }
        }
      }
    }
  }
  const area = 5 * size;
  return \`\${n} \${total}/\${area}\`;
}`,
  python: `def density(n, seed):
    size = n * n
    parent = [0] * (size + 1)
    total = 0
    for t in range(5):
        for i in range(1, size + 1):
            seed = seed * 48271 % 2147483647
            parent[i] = 0
            if seed < 1073741824:
                left = 0
                above = 0
                if (i - 1) % n != 0:
                    left = parent[i - 1]
                if i > n:
                    above = parent[i - n]
                while parent[left] != left:
                    left = parent[left]
                while parent[above] != above:
                    above = parent[above]
                if left == 0 and above == 0:
                    parent[i] = i
                    total += 1
                elif left == 0:
                    parent[i] = above
                else:
                    parent[i] = left
                    if above != 0 and above != left:
                        parent[above] = left
                        total -= 1
    area = 5 * size
    return f"{n} {total}/{area}"`,
  go: `func density(n int, seed int) string {
  size := n * n
  parent := make([]int, size + 1)
  total := 0
  for t := 0; t < 5; t++ {
    for i := 1; i < size + 1; i++ {
      seed = seed * 48271 % 2147483647
      parent[i] = 0
      if seed < 1073741824 {
        left := 0
        above := 0
        if (i - 1) % n != 0 { left = parent[i - 1] }
        if i > n { above = parent[i - n] }
        for parent[left] != left { left = parent[left] }
        for parent[above] != above { above = parent[above] }
        if left == 0 && above == 0 {
          parent[i] = i
          total++
        } else if left == 0 {
          parent[i] = above
        } else {
          parent[i] = left
          if above != 0 && above != left {
            parent[above] = left
            total--
          }
        }
      }
    }
  }
  area := 5 * size
  return fmt.Sprintf("%v %v/%v", n, total, area)
}`,
  rust: `fn density(n: i64, mut seed: i64) -> String {
  let size = n * n;
  let mut parent = vec![0; (size + 1) as usize];
  let mut total = 0;
  for _t in 0..5 {
    for i in 1..size + 1 {
      seed = seed * 48271 % 2147483647;
      parent[i as usize] = 0;
      if seed < 1073741824 {
        let mut left = 0;
        let mut above = 0;
        if (i - 1) % n != 0 { left = parent[(i - 1) as usize]; }
        if i > n { above = parent[(i - n) as usize]; }
        while parent[left as usize] != left { left = parent[left as usize]; }
        while parent[above as usize] != above { above = parent[above as usize]; }
        if left == 0 && above == 0 {
          parent[i as usize] = i;
          total += 1;
        } else if left == 0 {
          parent[i as usize] = above;
        } else {
          parent[i as usize] = left;
          if above != 0 && above != left {
            parent[above as usize] = left;
            total -= 1;
          }
        }
      }
    }
  }
  let area = 5 * size;
  format!("{} {}/{}", n, total, area)
}`,
};
export const clusterDensity = [clusters];
