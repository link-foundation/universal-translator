import assert from 'node:assert/strict';
import { display, roots, rows } from './matrix-output.mjs';

const example = [
  [12, -51, 4],
  [6, 167, -68],
  [-4, 24, -41],
];
const q = [
  [-6 / 7, 69 / 175, -58 / 175],
  [-3 / 7, -158 / 175, 6 / 175],
  [2 / 7, -6 / 35, -33 / 35],
];
const r = [
  [-14, -21, 14],
  [0, -175, 70],
  [0, 0, 35],
];
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const column = (a, j) => a.map((row) => row[j]);

function factors(a, orthogonal, upper) {
  for (const [i, row] of orthogonal.entries()) {
    for (const [j, other] of orthogonal.entries()) {
      assert(Math.abs(dot(row, other) - Number(i === j)) < 1e-12);
      assert(Math.abs(dot(row, column(upper, j)) - a[i][j]) < 1e-12);
      if (j < i) {
        assert.equal(upper[i][j], 0);
      }
    }
  }
  return [[a.flat(), a.length, a.length, 0], rows([...orthogonal, ...upper])];
}

// Check the answers without doing QR. At a least-squares minimum the
// residual is orthogonal to each column, even for inconsistent data.
function fit(a, b, coefficients) {
  const residual = a.map((row, i) => dot(row, coefficients) - b[i]);
  for (const j of coefficients.keys()) {
    assert(Math.abs(dot(column(a, j), residual)) < 1e-10);
  }
  return [
    [[...a.flat(), ...b], a.length, coefficients.length, 1],
    rows([coefficients]),
  ];
}

const cases = [
  factors(example, q, r),
  factors(
    [
      [0, 2],
      [-3, 1],
    ],
    [
      [0, -1],
      [1, 0],
    ],
    [
      [-3, 1],
      [0, -2],
    ]
  ),
  fit(
    Array.from({ length: 11 }, (_, x) => [x * x, x, 1]),
    [1, 6, 17, 34, 57, 86, 121, 162, 209, 262, 321],
    [3, 2, 1]
  ),
  fit(
    [
      [1, 0],
      [1, 1],
      [1, 2],
      [1, 3],
    ],
    [1, 2, 4, 8],
    [0.3, 2.3]
  ),
  fit([[-1], [-1], [-1]], [3, 4, 8], [-5]),
];

// Each implementation reflects a matrix extended with either the identity
// (to accumulate Q transpose) or a column of observations (to compute Q^T b).
export const qr = {
  pageid: 7300,
  revision: 414420,
  name: 'factor',
  realLists: true,
  inputs: cases.map(([input]) => input),
  expected: cases.map(([, answer]) => answer),
  javascript: `${display.javascript}

${roots.javascript}

function factor(a, m, n, solve) {
  let w = n + m;
  if (solve === 1) {
    w = n + 1;
  }
  const work = new Array(m*w).fill(0.0);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      work[i*w+j] = a[i*n+j];
    }
    if (solve === 1) {
      work[i*w+n] = a[m*n+i];
    } else {
      work[i*w+n+i] = 1.0;
    }
  }
  const v = new Array(m).fill(0.0);
  for (let k = 0; k < n; k++) {
    let square = 0.0;
    for (let i = k; i < m; i++) {
      v[i] = work[i*w+k];
      square += v[i] * v[i];
    }
    if (square === 0.0) {
      return "singular";
    }
    let norm = root(square);
    if (v[k] < 0.0) {
      norm = -norm;
    }
    v[k] += norm;
    let size = 1.0;
    for (let i = k+1; i < m; i++) {
      v[i] = v[i] / v[k];
      size += v[i] * v[i];
    }
    v[k] = 1.0;
    for (let j = k; j < w; j++) {
      let dot = 0.0;
      for (let i = k; i < m; i++) {
        dot += v[i] * work[i*w+j];
      }
      const scale = 2.0 * dot / size;
      for (let i = k; i < m; i++) {
        work[i*w+j] -= scale * v[i];
      }
    }
  }
  if (solve === 1) {
    const x = new Array(n).fill(0.0);
    let i = n;
    while (i > 0) {
      i--;
      let rhs = work[i*w+n];
      for (let j = i+1; j < n; j++) {
        rhs -= work[i*w+j] * x[j];
      }
      x[i] = rhs / work[i*w+i];
    }
    return display(x,n);
  }
  const q = new Array(m*m).fill(0.0);
  const r = new Array(m*n).fill(0.0);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      q[j*m+i] = work[i*w+n+j];
    }
    for (let j = 0; j < n; j++) {
      r[i*n+j] = work[i*w+j];
    }
  }
  return display(q,m) + "\\n" + display(r,n);
}`,
  python: `${display.python}

${roots.python}

def factor(values, height, width, fit):
    count = width + height
    if fit == 1:
        count = width + 1
    cols = [0.0] * (count * height)
    for row in range(height):
        for col in range(width):
            cols[col*height+row] = values[row*width+col]
        if fit == 1:
            cols[width*height+row] = values[width*height+row]
        else:
            cols[(width+row)*height+row] = 1.0
    normal = [0.0] * height
    for pivot in range(width):
        total = 0.0
        for row in range(pivot,height):
            val = cols[pivot*height+row]
            normal[row] = val
            total += val * val
        if total == 0.0:
            return "singular"
        first = normal[pivot]
        if first < 0.0:
            first -= square_root(total)
        else:
            first += square_root(total)
        norm = 0.0
        normal[pivot] = first
        for row in range(pivot,height):
            normal[row] = normal[row] / first
            norm += normal[row] * normal[row]
        beta = 2.0 / norm
        for col in range(pivot,count):
            base = col * height
            projection = 0.0
            for row in range(pivot,height):
                projection += cols[base+row] * normal[row]
            for row in range(pivot,height):
                cols[base+row] -= normal[row] * beta * projection
    if fit == 1:
        result = [0.0] * width
        for step in range(width):
            pos = width - 1 - step
            value = cols[width*height+pos]
            for col in range(pos+1,width):
                value -= cols[col*height+pos] * result[col]
            result[pos] = value / cols[pos*height+pos]
        return display(result,width)
    orthogonal = [0.0] * (height * height)
    upper = [0.0] * (height * width)
    for index in range(height*height):
        orthogonal[index] = cols[width*height+index]
    for col in range(width):
        for row in range(height):
            upper[row*width+col] = cols[col*height+row]
    return display(orthogonal,height) + "\\n" + display(upper,width)`,
  go: `${display.go}

${roots.go}

func factor(data []float64, rows int, columns int, regression int) string {
    stride := columns + rows
    if regression == 1 {
        stride = columns + 1
    }
    a := make([]float64, rows*stride)
    for i := 0; i < rows; i++ {
        base := stride * i
        for j := 0; j < columns; j++ {
            a[base+j] = data[columns*i+j]
        }
        if regression == 0 {
            a[base+columns+i] = 1.0
        } else {
            a[base+columns] = data[rows*columns+i]
        }
    }
    v := make([]float64, rows)
    for j := 0; j < columns; j++ {
        squares := 0.0
        for i := j; i < rows; i++ {
            value := a[i*stride+j]
            v[i] = value
            squares += value * value
        }
        if squares == 0.0 {
            return "singular"
        }
        alpha := sqrt(squares)
        if v[j] < 0.0 {
            alpha = -alpha
        }
        leading := v[j] + alpha
        v[j] = 1.0
        length := 1.0
        for i := j+1; i < rows; i++ {
            v[i] = v[i] / leading
            length += v[i] * v[i]
        }
        for k := j; k < stride; k++ {
            inner := a[j*stride+k]
            for i := j+1; i < rows; i++ {
                inner += a[i*stride+k] * v[i]
            }
            multiple := inner * 2.0 / length
            for i := j; i < rows; i++ {
                a[i*stride+k] -= v[i] * multiple
            }
        }
    }
    if regression == 1 {
        answer := make([]float64, columns)
        row := columns
        for row > 0 {
            row--
            sum := 0.0
            for k := row+1; k < columns; k++ {
                sum += answer[k] * a[row*stride+k]
            }
            answer[row] = (a[row*stride+columns] - sum) / a[row*stride+row]
        }
        return display(answer,columns)
    }
    q := make([]float64, rows*rows)
    r := make([]float64, rows*columns)
    for row := 0; row < rows; row++ {
        for col := 0; col < rows; col++ {
            q[row*rows+col] = a[col*stride+columns+row]
        }
        for col := 0; col < columns; col++ {
            r[row*columns+col] = a[row*stride+col]
        }
    }
    return display(q,rows) + "\\n" + display(r,columns)
}`,
  rust: `${display.rust}

${roots.rust}

fn factor(input: Vec<f64>, m: i64, n: i64, solve: i64) -> String {
    let mut width = n + m;
    if solve == 1 {
        width = n + 1;
    }
    let mut matrix = vec![0.0; (width*m) as usize];
    for i in 0..m {
        for j in 0..n {
            matrix[(i*width+j) as usize] = input[(i*n+j) as usize];
        }
        if solve == 1 {
            matrix[(i*width+n) as usize] = input[(m*n+i) as usize];
        } else {
            matrix[(i*width+n+i) as usize] = 1.0;
        }
    }
    let mut direction = vec![0.0; m as usize];
    for k in 0..n {
        let mut squared = 0.0;
        for i in k..m {
            let item = matrix[(i*width+k) as usize];
            squared += item * item;
            direction[i as usize] = item;
        }
        if squared == 0.0 {
            return String::from("singular");
        }
        let mut offset = positive_root(squared);
        if direction[k as usize] < 0.0 {
            offset = -offset;
        }
        let divisor = direction[k as usize] + offset;
        direction[k as usize] = 1.0;
        let mut magnitude = 1.0;
        for i in (k+1)..m {
            let scaled = direction[i as usize] / divisor;
            direction[i as usize] = scaled;
            magnitude += scaled * scaled;
        }
        let beta = 2.0 / magnitude;
        for j in k..width {
            let mut product = 0.0;
            for i in k..m {
                product += direction[i as usize] * matrix[(i*width+j) as usize];
            }
            for i in k..m {
                matrix[(i*width+j) as usize] -= product * beta * direction[i as usize];
            }
        }
    }
    if solve == 1 {
        let mut solution = vec![0.0; n as usize];
        for index in 0..n {
            let row = n - index - 1;
            let mut target = matrix[(row*width+n) as usize];
            for j in (row+1)..n {
                target -= solution[j as usize] * matrix[(row*width+j) as usize];
            }
            solution[row as usize] = target / matrix[(row*width+row) as usize];
        }
        return display(solution,n);
    }
    let mut left = vec![0.0; (m*m) as usize];
    let mut right = vec![0.0; (m*n) as usize];
    for i in 0..m {
        for j in 0..m {
            left[(i*m+j) as usize] = matrix[(j*width+n+i) as usize];
        }
        for j in 0..n {
            right[(i*n+j) as usize] = matrix[(i*width+j) as usize];
        }
    }
    return display(left,m) + "\\n" + &display(right,n);
}`,
};
