import assert from 'node:assert/strict';
import { display, rows } from './matrix-output.mjs';

// Each case supplies A, the expected lower and upper factors, and the
// source row for each output row. Every program returns L, U and P as
// three consecutive row-major blocks.
const cases = [
  [
    [
      [1, 3, 5],
      [2, 4, 7],
      [1, 1, 0],
    ],
    [
      [1, 0, 0],
      [0.5, 1, 0],
      [0.5, -1, 1],
    ],
    [
      [2, 4, 7],
      [0, 1, 1.5],
      [0, 0, -2],
    ],
    [1, 0, 2],
  ],
  [
    [
      [11, 9, 24, 2],
      [1, 5, 2, 6],
      [3, 17, 18, 1],
      [2, 5, 7, 1],
    ],
    [
      [1, 0, 0, 0],
      [3 / 11, 1, 0, 0],
      [1 / 11, 23 / 80, 1, 0],
      [2 / 11, 37 / 160, 1 / 278, 1],
    ],
    [
      [11, 9, 24, 2],
      [0, 160 / 11, 126 / 11, 5 / 11],
      [0, 0, -139 / 40, 91 / 16],
      [0, 0, 0, 71 / 139],
    ],
    [0, 2, 1, 3],
  ],
  [
    [
      [0.5, 1],
      [-2, 3],
    ],
    [
      [1, 0],
      [-0.25, 1],
    ],
    [
      [-2, 3],
      [0, 1.75],
    ],
    [1, 0],
  ],
  [
    [
      [1, 2],
      [2, 4],
    ],
    [
      [1, 0],
      [0.5, 1],
    ],
    [
      [2, 4],
      [0, 0],
    ],
    [1, 0],
  ],
  [
    [
      [0, 1, 0],
      [0, 0, 1],
      [0, 2, 3],
    ],
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [0, 1, 0],
      [0, 2, 3],
      [0, 0, 1],
    ],
    [0, 2, 1],
  ],
  [[[0]], [[1]], [[0]], [0]],
];

function expected([matrix, lower, upper, order]) {
  const identity = order.map((_, i) => order.map((_, j) => Number(i === j)));
  const permutation = order.map((i) => identity[i]);
  assert.equal(new Set(order).size, matrix.length);
  for (const [i, row] of lower.entries()) {
    assert(row[i] === 1 && row.slice(i + 1).every((x) => x === 0));
    assert(upper[i].slice(0, i).every((x) => x === 0));
    for (const [j, entry] of matrix[order[i]].entries()) {
      const product = row.reduce((sum, x, k) => sum + x * upper[k][j], 0);
      assert(Math.abs(product - entry) < 1e-12);
    }
  }
  return rows([...lower, ...upper, ...permutation]);
}

export const lu = {
  pageid: 6783,
  revision: 418465,
  name: 'factor',
  realLists: true,
  inputs: cases.map(([matrix]) => [matrix.flat(), matrix.length]),
  expected: cases.map(expected),
  javascript: `${display.javascript}

function decompose(a, n) {
  const blocks = new Array(3*n*n).fill(0.0);
  const size = n*n;
  for (let i = 0; i < size; i++) {
    blocks[size+i] = a[i];
  }
  for (let i = 0; i < n; i++) {
    blocks[2*size+i*n+i] = 1.0;
  }
  for (let k = 0; k < n; k++) {
    let pivot = k;
    let best = 0.0;
    for (let row = k; row < n; row++) {
      let x = blocks[size+row*n+k];
      if (x < 0.0) {
        x = -x;
      }
      if (x > best) {
        best = x;
        pivot = row;
      }
    }
    if (k !== pivot) {
      for (let b = 0; b < 3; b++) {
        for (let col = 0; col < n; col++) {
          const left = b*size + k*n+col;
          const right = b*size + pivot*n+col;
          const saved = blocks[left];
          blocks[left] = blocks[right];
          blocks[right] = saved;
        }
      }
    }
    blocks[k*n+k] = 1.0;
    if (best > 0.0) {
      for (let i = k+1; i < n; i++) {
        const multiplier = blocks[size+i*n+k] / blocks[size+k*n+k];
        blocks[i*n+k] = multiplier;
        blocks[size+i*n+k] = 0.0;
        for (let j = k+1; j < n; j++) {
          blocks[size+i*n+j] -= multiplier * blocks[size+k*n+j];
        }
      }
    }
  }
  return blocks;
}

function factor(matrix, n) {
  return display(decompose(matrix,n),n);
}`,
  python: `${display.python}

def lu(matrix, width):
    out = [0.0] * (3 * width * width)
    u = width * width
    p = 2 * u
    for i in range(width):
        out[p+i*width+i] = 1.0
        for j in range(width):
            out[u+i*width+j] = matrix[i*width+j]
    for col in range(width):
        first = col * width
        pivot = first
        for row in range(col+1, width):
            test = out[u+row*width+col]
            high = out[u+pivot+col]
            if high < 0.0:
                high = -high
            if test > high or test < -high:
                pivot = row * width
        for part in range(3):
            offset = part * u
            for j in range(width):
                a = offset + first + j
                b = offset + pivot + j
                temp = out[a]
                out[a] = out[b]
                out[b] = temp
        out[first+col] = 1.0
        divisor = out[u+first+col]
        if divisor != 0.0:
            for i in range(col+1, width):
                base = i * width
                scale = out[u+base+col] / divisor
                out[base+col] = scale
                out[u+base+col] = 0.0
                for j in range(col+1, width):
                    out[u+base+j] = out[u+base+j] - scale * out[u+first+j]
    return out

def factor(values, n):
    return display(lu(values, n), n)`,
  go: `${display.go}

func magnitude(x float64) float64 {
    if x < 0.0 {
        return -x
    }
    return x
}

func eliminate(a []float64, n int) []float64 {
    m := make([]float64, 3*n*n)
    u := n*n
    for i := 0; i < u; i++ {
        m[u+i] = a[i]
    }
    for i := 0; i < n; i++ {
        m[2*u+i*n+i] = 1.0
    }
    for k := 0; k < n; k++ {
        top := k*n
        pick := top
        for r := k+1; r < n; r++ {
            if magnitude(m[u+r*n+k]) > magnitude(m[u+pick+k]) {
                pick = r*n
            }
        }
        if pick != top {
            for j := 0; j < n; j++ {
                for b := 0; b < 3; b++ {
                    d := b*u+j
                    v := m[d+top]
                    m[d+top] = m[d+pick]
                    m[d+pick] = v
                }
            }
        }
        m[top+k] = 1.0
        diagonal := m[u+top+k]
        if diagonal != 0.0 {
            for i := k+1; i < n; i++ {
                current := i*n
                m[current+k] = m[u+current+k] / diagonal
                m[u+current+k] = 0.0
                for j := k+1; j < n; j++ {
                    m[u+current+j] -= m[current+k] * m[u+top+j]
                }
            }
        }
    }
    return m
}

func factor(data []float64, n int) string {
    return display(eliminate(data,n),n)
}`,
  rust: `${display.rust}

fn pivoted(a: Vec<f64>, n: i64) -> Vec<f64> {
    let mut result = vec![0.0; (3 * n * n) as usize];
    let span = n * n;
    for row in 0..n {
        result[(2*span+row*n+row) as usize] = 1.0;
        for col in 0..n {
            let at = row*n+col;
            result[(span+at) as usize] = a[at as usize];
        }
    }
    for j in 0..n {
        let mut selected = j;
        let mut maximum = 0.0;
        for i in j..n {
            let mut size = result[(span+i*n+j) as usize];
            if size < 0.0 {
                size = -size;
            }
            if size > maximum {
                maximum = size;
                selected = i;
            }
        }
        if selected != j {
            for layer in 0..3 {
                let base = layer * span;
                for k in 0..n {
                    let x = (base+j*n+k) as usize;
                    let y = (base+selected*n+k) as usize;
                    let previous = result[y];
                    result[y] = result[x];
                    result[x] = previous;
                }
            }
        }
        result[(j*n+j) as usize] = 1.0;
        if maximum > 0.0 {
            let next = j+1;
            for r in next..n {
                let offset = span+r*n;
                let ratio = result[(offset+j) as usize] / result[(span+j*n+j) as usize];
                result[(r*n+j) as usize] = ratio;
                result[(offset+j) as usize] = 0.0;
                for c in next..n {
                    let change = ratio * result[(span+j*n+c) as usize];
                    result[(offset+c) as usize] -= change;
                }
            }
        }
    }
    return result;
}

fn factor(data: Vec<f64>, width: i64) -> String {
    return display(pivoted(data,width),width);
}`,
};
