import assert from 'node:assert/strict';
import { display, roots, rows } from './matrix-output.mjs';

// Check answers using the defining identities. Do not use any of the
// iterative solvers to compute the expected values or select their signs.
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
function basis(matrix, n) {
  assert.equal(matrix.length, n);
  for (const [i, row] of matrix.entries()) {
    assert.equal(row.length, n);
    for (const [j, other] of matrix.entries()) {
      assert(Math.abs(dot(row, other) - Number(i === j)) < 1e-12);
    }
  }
}

function factors(a, u, values, v) {
  const m = a.length;
  const n = a[0].length;
  basis(u, m);
  basis(v, n);
  assert.equal(values.length, Math.min(m, n));
  for (const [i, x] of values.entries()) {
    assert(x >= 0 && (!i || x <= values[i - 1]));
  }
  const sigma = a.map((row, i) => row.map((_, j) => (i === j ? values[i] : 0)));
  for (const [i, row] of a.entries()) {
    assert.equal(row.length, n);
    for (const [j, x] of row.entries()) {
      const product = values.reduce(
        (sum, d, k) => sum + u[i][k] * d * v[j][k],
        0
      );
      assert(Math.abs(product - x) < 1e-12);
    }
  }
  return [[m, n, a.flat()], [u, sigma, v].map(rows).join('\n\n')];
}

const half = Math.SQRT1_2;
const third = 1 / Math.sqrt(3);
const sixth = 1 / Math.sqrt(6);
const tenth = 1 / Math.sqrt(10);
const identity = [
  [1, 0],
  [0, 1],
];
const rotation = [
  [half, half],
  [half, -half],
];
const cases = [
  factors(
    [
      [3, 0],
      [4, 5],
    ],
    [
      [tenth, 3 * tenth],
      [3 * tenth, -tenth],
    ],
    [3 * Math.sqrt(5), Math.sqrt(5)],
    rotation
  ),
  factors(
    [
      [1, 1],
      [2, 0],
      [0, 2],
    ],
    [
      [third, 0, 2 * sixth],
      [third, half, -sixth],
      [third, -half, -sixth],
    ],
    [Math.sqrt(6), 2],
    rotation
  ),
  factors(
    [
      [3, 4, 0],
      [0, 0, 2],
    ],
    identity,
    [5, 2],
    [
      [0.6, 0, 0.8],
      [0.8, 0, -0.6],
      [0, 1, 0],
    ]
  ),
  factors(
    [
      [1, 1],
      [1, 1],
      [0, 0],
    ],
    [
      [half, half, 0],
      [half, -half, 0],
      [0, 0, 1],
    ],
    [2, 0],
    rotation
  ),
  factors(
    [
      [0, -2],
      [2, 0],
    ],
    [
      [0, -1],
      [1, 0],
    ],
    [2, 2],
    identity
  ),
  factors([[0, 0]], [[1]], [0], identity),
  factors(
    [
      [6, 3, -6],
      [-4, 4, -2],
      [1, 2, 2],
    ],
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [9, 6, 3],
    [
      [2 / 3, -2 / 3, 1 / 3],
      [1 / 3, 2 / 3, 2 / 3],
      [-2 / 3, -1 / 3, 2 / 3],
    ]
  ),
];

// One-sided Jacobi rotations on [A; I] keep the right singular vectors
// synchronized with the columns of A. Complete U even for deficient rank.
export const svd = {
  pageid: 18335,
  revision: 417626,
  name: 'decompose',
  realLists: true,
  inputs: cases.map(([input]) => input),
  expected: cases.map(([, answer]) => answer),
  javascript: `${display.javascript}

${roots.javascript}

function decompose(m, n, data) {
  let scale = 0.0;
  for (const x of data) {
    if (x > scale) {
      scale = x;
    }
    if (-x > scale) {
      scale = -x;
    }
  }
  if (scale === 0.0) {
    scale = 1.0;
  }
  const a = new Array((m+n)*n).fill(0.0);
  for (let k = 0; k < m*n; k++) {
    a[k] = data[k] / scale;
  }
  for (let j = 0; j < n; j++) {
    a[(m+j)*n+j] = 1.0;
  }
  for (let sweep = 0; sweep < 64; sweep++) {
    let moves = 0;
    for (let p = 0; p < n; p++) {
      for (let q = p+1; q < n; q++) {
        let xx = 0.0;
        let xy = 0.0;
        let yy = 0.0;
        for (let i = 0; i < m; i++) {
          const x = a[i*n+p];
          const y = a[i*n+q];
          xx += x*x;
          xy += x*y;
          yy += y*y;
        }
        if (xx > 1e-26 && yy > 1e-26 && xy*xy > 1e-26*xx*yy) {
          const diff = yy - xx;
          let gap = root(diff*diff + 4.0*xy*xy);
          if (diff < 0.0) {
            gap = -gap;
          }
          const t = 2.0*xy / (diff + gap);
          const c = 1.0 / root(1.0 + t*t);
          const s = t*c;
          for (let i = 0; i < m+n; i++) {
            const x = a[i*n+p];
            const y = a[i*n+q];
            a[i*n+p] = c*x - s*y;
            a[i*n+q] = s*x + c*y;
          }
          moves++;
        }
      }
    }
    if (moves === 0) {
      break;
    }
  }
  const sizes = new Array(n).fill(0.0);
  const u = new Array(m*m).fill(0.0);
  const v = new Array(n*n).fill(0.0);
  const sigma = new Array(m*n).fill(0.0);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < m; i++) {
      sizes[j] += a[i*n+j]*a[i*n+j];
    }
  }
  let rank = 0;
  for (let j = 0; j < n; j++) {
    let best = 0;
    for (let k = 1; k < n; k++) {
      if (sizes[k] > sizes[best]) {
        best = k;
      }
    }
    for (let i = 0; i < n; i++) {
      v[i*n+j] = a[(m+i)*n+best];
    }
    if (j < m && sizes[best] > 1e-24) {
      const norm = root(sizes[best]);
      sigma[j*n+j] = scale*norm;
      for (let i = 0; i < m; i++) {
        u[i*m+j] = a[i*n+best] / norm;
      }
      rank++;
    }
    sizes[best] = -1.0;
  }
  for (let axis = 0; axis < m; axis++) {
    if (rank === m) {
      break;
    }
    for (let i = 0; i < m; i++) {
      u[i*m+rank] = 0.0;
    }
    u[axis*m+rank] = 1.0;
    for (let j = 0; j < rank; j++) {
      let dot = 0.0;
      for (let i = 0; i < m; i++) {
        dot += u[i*m+rank]*u[i*m+j];
      }
      for (let i = 0; i < m; i++) {
        u[i*m+rank] -= dot*u[i*m+j];
      }
    }
    let size = 0.0;
    for (let i = 0; i < m; i++) {
      size += u[i*m+rank]*u[i*m+rank];
    }
    if (size > 1e-20) {
      const norm = root(size);
      for (let i = 0; i < m; i++) {
        u[i*m+rank] = u[i*m+rank] / norm;
      }
      rank++;
    }
  }
  return display(u,m) + "\\n\\n" + display(sigma,n) + "\\n\\n" + display(v,n);
}`,
  python: `${display.python}

${roots.python}

def decompose(height, width, entries):
    largest = 0.0
    for value in entries:
        magnitude = value
        if magnitude < 0.0:
            magnitude = -magnitude
        if magnitude > largest:
            largest = magnitude
    if largest == 0.0:
        largest = 1.0
    stride = height + width
    cols = [0.0] * (stride * width)
    for j in range(width):
        base = j * stride
        for i in range(height):
            cols[base+i] = entries[i*width+j] / largest
        cols[base+height+j] = 1.0
    for sweep in range(64):
        changes = 0
        for first in range(width):
            p = stride * first
            for second in range(first+1,width):
                q = stride * second
                left = 0.0
                right = 0.0
                product = 0.0
                for pos in range(height):
                    left += cols[p+pos] * cols[p+pos]
                    right += cols[q+pos] * cols[q+pos]
                    product += cols[p+pos] * cols[q+pos]
                if left > 1e-26 and right > 1e-26 and product*product > left*right*1e-26:
                    difference = right - left
                    twice = 2.0 * product
                    length = square_root(twice*twice + difference*difference)
                    denominator = difference + length
                    if difference < 0.0:
                        denominator = difference - length
                    tangent = twice / denominator
                    cosine = 1.0 / square_root(1.0 + tangent*tangent)
                    sine = tangent * cosine
                    for pos in range(stride):
                        a = cols[p+pos]
                        b = cols[q+pos]
                        cols[p+pos] = a*cosine - b*sine
                        cols[q+pos] = a*sine + b*cosine
                    changes += 1
        if changes == 0:
            break
    norms = [0.0] * width
    for col in range(width):
        squared = 0.0
        for row in range(height):
            element = cols[col*stride+row]
            squared += element * element
        norms[col] = squared
    singular = [0.0] * (height*width)
    basis = [0.0] * (height*height)
    vectors = [0.0] * (width*width)
    used = 0
    for col in range(width):
        longest = -1.0
        chosen = 0
        for k in range(width):
            if norms[k] > longest:
                chosen = k
                longest = norms[k]
        norms[chosen] = -1.0
        start = chosen * stride
        for row in range(width):
            vectors[row*width+col] = cols[start+height+row]
        if col < height and longest > 1e-24:
            divisor = square_root(longest)
            singular[col*width+col] = largest * divisor
            for row in range(height):
                basis[row*height+col] = cols[start+row] / divisor
            used += 1
    for unit in range(height):
        if used == height:
            break
        candidate = [0.0] * height
        candidate[unit] = 1.0
        for col in range(used):
            projection = 0.0
            for row in range(height):
                projection += basis[row*height+col] * candidate[row]
            for row in range(height):
                candidate[row] -= projection * basis[row*height+col]
        remainder = 0.0
        for item in candidate:
            remainder += item*item
        if remainder > 1e-20:
            divisor = square_root(remainder)
            for row in range(height):
                basis[row*height+used] = candidate[row] / divisor
            used += 1
    return display(basis,height) + "\\n\\n" + display(singular,width) + "\\n\\n" + display(vectors,width)`,
  go: `${display.go}

${roots.go}

func decompose(rows int, columns int, data []float64) string {
    peak := 0.0
    for i := 0; i < len(data); i++ {
        if data[i] > peak {
            peak = data[i]
        } else if data[i] < -peak {
            peak = -data[i]
        }
    }
    if peak == 0.0 {
        peak = 1.0
    }
    work := make([]float64, rows*columns)
    right := make([]float64, columns*columns)
    for i := 0; i < rows*columns; i++ {
        work[i] = data[i] / peak
    }
    for i := 0; i < columns; i++ {
        right[i*columns+i] = 1.0
    }
    for pass := 0; pass < 64; pass++ {
        count := 0
        for j := 0; j < columns; j++ {
            for k := j+1; k < columns; k++ {
                a := 0.0
                b := 0.0
                d := 0.0
                for r := 0; r < rows; r++ {
                    p := r*columns+j
                    q := r*columns+k
                    a += work[p]*work[p]
                    b += work[p]*work[q]
                    d += work[q]*work[q]
                }
                if a > 1e-26 && d > 1e-26 && b*b > 1e-26*a*d {
                    offset := (d - a) * 0.5
                    radius := sqrt(offset*offset + b*b)
                    if offset < 0.0 {
                        radius = -radius
                    }
                    t := b / (offset + radius)
                    c := 1.0 / sqrt(1.0 + t*t)
                    s := c*t
                    for r := 0; r < rows; r++ {
                        p := r*columns+j
                        q := r*columns+k
                        old := work[p]
                        work[p] = old*c - work[q]*s
                        work[q] = old*s + work[q]*c
                    }
                    for r := 0; r < columns; r++ {
                        p := r*columns+j
                        q := r*columns+k
                        old := right[p]
                        right[p] = old*c - right[q]*s
                        right[q] = old*s + right[q]*c
                    }
                    count++
                }
            }
        }
        if count == 0 {
            break
        }
    }
    weights := make([]float64, columns)
    for r := 0; r < rows; r++ {
        for j := 0; j < columns; j++ {
            value := work[r*columns+j]
            weights[j] += value * value
        }
    }
    u := make([]float64, rows*rows)
    sigma := make([]float64, rows*columns)
    v := make([]float64, columns*columns)
    rank := 0
    for index := 0; index < columns; index++ {
        selected := 0
        for j := 1; j < columns; j++ {
            if weights[j] > weights[selected] {
                selected = j
            }
        }
        if weights[selected] > 1e-24 && index < rows {
            magnitude := sqrt(weights[selected])
            sigma[index*columns+index] = magnitude * peak
            for r := 0; r < rows; r++ {
                u[r*rows+index] = work[r*columns+selected] / magnitude
            }
            rank++
        }
        weights[selected] = -1.0
        for j := 0; j < columns; j++ {
            v[j*columns+index] = right[j*columns+selected]
        }
    }
    vector := make([]float64, rows)
    for step := 0; step < rows; step++ {
        if rank == rows {
            break
        }
        for r := 0; r < rows; r++ {
            vector[r] = 0.0
        }
        vector[step] = 1.0
        for j := 0; j < rank; j++ {
            component := 0.0
            for r := 0; r < rows; r++ {
                component += vector[r]*u[r*rows+j]
            }
            for r := 0; r < rows; r++ {
                vector[r] -= u[r*rows+j]*component
            }
        }
        total := 0.0
        for r := 0; r < rows; r++ {
            total += vector[r]*vector[r]
        }
        if total > 1e-20 {
            divisor := sqrt(total)
            for r := 0; r < rows; r++ {
                u[r*rows+rank] = vector[r] / divisor
            }
            rank++
        }
    }
    return display(u,rows) + "\\n\\n" + display(sigma,columns) + "\\n\\n" + display(v,columns)
}`,
  rust: `${display.rust}

${roots.rust}

fn decompose(m: i64, n: i64, values: Vec<f64>) -> String {
    let mut scale = 0.0;
    for k in 0..(m*n) {
        let mut size = values[k as usize];
        if size < 0.0 {
            size = -size;
        }
        if size > scale {
            scale = size;
        }
    }
    if scale == 0.0 {
        scale = 1.0;
    }
    let stride = m + n;
    let mut work = vec![0.0; (n*stride) as usize];
    for j in 0..n {
        for i in 0..m {
            work[(j*stride+i) as usize] = values[(i*n+j) as usize] / scale;
        }
        work[(j*stride+m+j) as usize] = 1.0;
    }
    let mut iterations = 0;
    while iterations < 64 {
        iterations += 1;
        let mut rotations = 0;
        for l in 0..n {
            for r in (l+1)..n {
                let left = l*stride;
                let right = r*stride;
                let mut aa = 0.0;
                let mut ab = 0.0;
                let mut bb = 0.0;
                for i in 0..m {
                    let a = work[(left+i) as usize];
                    let b = work[(right+i) as usize];
                    aa += a*a;
                    ab += a*b;
                    bb += b*b;
                }
                if aa > 1e-26 && bb > 1e-26 && ab*ab > aa*bb*1e-26 {
                    let g = bb - aa;
                    let twice = 2.0 * ab;
                    let mut delta = positive_root(g*g + twice*twice);
                    if g < 0.0 {
                        delta = -delta;
                    }
                    let ratio = twice / (g + delta);
                    let cosine = 1.0 / positive_root(1.0 + ratio*ratio);
                    let sine = ratio * cosine;
                    for k in 0..stride {
                        let x = work[(left+k) as usize];
                        let y = work[(right+k) as usize];
                        work[(left+k) as usize] = cosine*x - sine*y;
                        work[(right+k) as usize] = sine*x + cosine*y;
                    }
                    rotations += 1;
                }
            }
        }
        if rotations == 0 {
            break;
        }
    }
    let mut scores = vec![0.0; n as usize];
    for j in 0..n {
        for i in 0..m {
            let item = work[(j*stride+i) as usize];
            scores[j as usize] += item * item;
        }
    }
    let mut u = vec![0.0; (m*m) as usize];
    let mut diagonal = vec![0.0; (m*n) as usize];
    let mut v = vec![0.0; (n*n) as usize];
    let mut rank = 0;
    for col in 0..n {
        let mut winner = 0;
        for j in 1..n {
            if scores[j as usize] > scores[winner as usize] {
                winner = j;
            }
        }
        let offset = stride * winner;
        for i in 0..n {
            v[(i*n+col) as usize] = work[(offset+m+i) as usize];
        }
        let square = scores[winner as usize];
        scores[winner as usize] = -1.0;
        if square > 1e-24 && col < m {
            let length = positive_root(square);
            diagonal[(col*n+col) as usize] = scale * length;
            for i in 0..m {
                u[(i*m+col) as usize] = work[(offset+i) as usize] / length;
            }
            rank += 1;
        }
    }
    for axis in 0..m {
        if rank == m {
            break;
        }
        let mut direction = vec![0.0; m as usize];
        direction[axis as usize] = 1.0;
        for col in 0..rank {
            let mut coefficient = 0.0;
            for i in 0..m {
                coefficient += u[(i*m+col) as usize] * direction[i as usize];
            }
            for i in 0..m {
                direction[i as usize] -= coefficient * u[(i*m+col) as usize];
            }
        }
        let mut squared = 0.0;
        for i in 0..m {
            let entry = direction[i as usize];
            squared += entry * entry;
        }
        if squared > 1e-20 {
            let norm = positive_root(squared);
            for i in 0..m {
                u[(i*m+rank) as usize] = direction[i as usize] / norm;
            }
            rank += 1;
        }
    }
    return display(u,m) + "\\n\\n" + &display(diagonal,n) + "\\n\\n" + &display(v,n);
}`,
};
