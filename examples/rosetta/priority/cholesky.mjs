import assert from 'node:assert/strict';
import { display, rows } from './matrix-output.mjs';

// Check the rounded reference factors independently by multiplying L by
// its transpose. Positive diagonal and triangularity select a unique root.
const cases = [
  [
    [
      [25, 15, -5],
      [15, 18, 0],
      [-5, 0, 11],
    ],
    [
      [5, 0, 0],
      [3, 3, 0],
      [-1, 1, 3],
    ],
  ],
  [
    [
      [18, 22, 54, 42],
      [22, 70, 86, 62],
      [54, 86, 174, 134],
      [42, 62, 134, 106],
    ],
    [
      [4.24264, 0, 0, 0],
      [5.18545, 6.56591, 0, 0],
      [12.72792, 3.04604, 1.64974, 0],
      [9.89949, 1.62455, 1.84971, 1.39262],
    ],
  ],
  [[[0.0625]], [[0.25]]],
  [
    [
      [1, 1, 1],
      [1, 2, 3],
      [1, 3, 6],
    ],
    [
      [1, 0, 0],
      [1, 1, 0],
      [1, 2, 1],
    ],
  ],
  [
    [
      [2, -1],
      [-1, 2],
    ],
    [
      [Math.sqrt(2), 0],
      [-Math.SQRT1_2, Math.sqrt(1.5)],
    ],
  ],
];

function expected([matrix, lower]) {
  for (const [i, row] of lower.entries()) {
    assert(row[i] > 0 && row.slice(i + 1).every((x) => x === 0));
    for (const [j, other] of lower.entries()) {
      const entry = row.reduce((sum, x, k) => sum + x * other[k], 0);
      assert(Math.abs(entry - matrix[i][j]) < 0.0003);
    }
  }
  return rows(lower);
}

export const cholesky = {
  pageid: 6760,
  revision: 414112,
  name: 'factor',
  realLists: true,
  inputs: cases.map(([matrix]) => [matrix.flat(), matrix.length]),
  expected: cases.map(expected),
  javascript: `${display.javascript}

function root(x) {
  let v = x + 1.0;
  let next = (v + x / v) / 2.0;
  while (next < v) {
    v = next;
    next = (v + x / v) / 2.0;
  }
  return v;
}

function cholesky(a, n) {
  const lower = new Array(n * n).fill(0.0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let x = a[i*n+j];
      for (let k = 0; k < j; k++) {
        x -= lower[i*n+k] * lower[j*n+k];
      }
      if (i === j) {
        lower[i*n+j] = root(x);
      } else {
        lower[i*n+j] = x / lower[j*n+j];
      }
    }
  }
  return lower;
}

function factor(matrix, n) {
  return display(cholesky(matrix,n),n);
}`,
  python: `${display.python}

def square_root(x):
    y = 1.0 + x
    while y > x / y:
        step = 0.5 * (y + x / y)
        if step >= y:
            return y
        y = step
    return y

def lower_factor(matrix, size):
    result = [0.0] * (size * size)
    for col in range(size):
        for row in range(col, size):
            index = row * size + col
            term = matrix[index]
            for k in range(col):
                term -= result[row * size + k] * result[col * size + k]
            if col == row:
                result[index] = square_root(term)
            else:
                result[index] = term / result[col * size + col]
    return result

def factor(values, n):
    return display(lower_factor(values, n), n)`,
  go: `${display.go}

func sqrt(x float64) float64 {
    z := x + 1.0
    y := 0.5 * (z + x / z)
    for y < z {
        z = y
        y = 0.5 * (z + x / z)
    }
    return z
}

func cholesky(entries []float64, n int) []float64 {
    triangle := make([]float64, n*n)
    for r := 0; r < n; r++ {
        start := r*n
        for c := 0; c <= r; c++ {
            dot := 0.0
            for j := 0; j < c; j++ {
                dot += triangle[start+j] * triangle[c*n+j]
            }
            residual := entries[start+c] - dot
            if r == c {
                triangle[start+c] = sqrt(residual)
            } else {
                triangle[start+c] = residual / triangle[c*n+c]
            }
        }
    }
    return triangle
}

func factor(a []float64, n int) string {
    return display(cholesky(a,n),n)
}`,
  rust: `${display.rust}

fn positive_root(value: f64) -> f64 {
    let mut high = value + 1.0;
    let mut guess = (high + value / high) * 0.5;
    while guess < high {
        high = guess;
        guess = (high + value / high) * 0.5;
    }
    return high;
}

fn lower(a: Vec<f64>, width: i64) -> Vec<f64> {
    let mut l = vec![0.0; (width * width) as usize];
    for j in 0..width {
        for i in j..width {
            let at = (i * width + j) as usize;
            let mut rest = a[at];
            for t in 0..j {
                rest -= l[(i * width + t) as usize] * l[(j * width + t) as usize];
            }
            if i == j {
                l[at] = positive_root(rest);
            } else {
                l[at] = rest / l[(j * width + j) as usize];
            }
        }
    }
    return l;
}

fn factor(data: Vec<f64>, n: i64) -> String {
    return display(lower(data,n),n);
}`,
};
