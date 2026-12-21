import assert from 'node:assert/strict';
import { fixedDisplay } from './matrix-output.mjs';

const intervals = [
  [[0, 1], 10],
  [[-1, 1], 10],
  [[1, 2], 6],
  [[0, 1], 1],
];
// Discrete cosine transform at the zeros of T_n. The constant term
// is the coefficient of T_0 itself, without a further half on evaluation.
function coefficients([[a, b], n]) {
  const theta = Array.from({ length: n }, (_, i) => (Math.PI * (i + 0.5)) / n);
  const values = theta.map((t) =>
    Math.cos((a + b + (b - a) * Math.cos(t)) / 2)
  );
  const result = theta.map(
    (_, k) =>
      ((k === 0 ? 1 : 2) *
        values.reduce(
          (sum, value, j) => sum + value * Math.cos(k * theta[j]),
          0
        )) /
      n
  );
  for (const [i, t] of theta.entries()) {
    const recovered = result.reduce(
      (sum, c, j) => sum + c * Math.cos(j * t),
      0
    );
    assert(Math.abs(recovered - values[i]) < 1e-14);
  }
  return result
    .map((x) => (Math.abs(x) < 5e-13 ? '0.000000000000' : x.toFixed(12)))
    .join(' ');
}

// The programs compute cos(x) on [-pi,pi] and accumulate T_k by recurrence.
const precise = fixedDisplay(12);
export const chebyshev = {
  pageid: 10743,
  revision: 420797,
  name: 'approximate',
  inputs: intervals,
  expected: intervals.map(coefficients),
  realLists: true,
  javascript: `${precise.javascript}

function cosine(x) {
  let total = 1.0;
  let term = 1.0;
  let d = 2.0;
  while (d <= 36.0) {
    term = -term*x*x/(d*(d-1.0));
    total += term;
    d += 2.0;
  }
  return total;
}

function approximate(interval,n) {
  const out = new Array(n).fill(0.0);
  let count = 0.0;
  for (let i=0; i<n; i++) {
    count += 1.0;
  }
  let position = 0.5;
  for (let j=0; j<n; j++) {
    const node = cosine(3.141592653589793*position/count);
    position += 1.0;
    const value = cosine(interval[0]+(interval[1]-interval[0])*(1.0+node)/2.0);
    let last = node;
    let basis = 1.0;
    for (let k=0; k<n; k++) {
      out[k] += basis*value;
      const next = 2.0*node*basis-last;
      last = basis;
      basis = next;
    }
  }
  for (let k=0; k<n; k++) {
    out[k] = 2.0*out[k]/count;
  }
  out[0] = out[0]/2.0;
  return display(out,n);
}`,
  python: `${precise.python}

def cosine(angle):
    accum = 1.0
    index = 36.0
    while index > 0.0:
        accum = 1.0-angle*angle*accum/(index*(index-1.0))
        index -= 2.0
    return accum

def approximate(bounds,size):
    sums = [0.0]*size
    polynomials = [0.0]*size
    midpoint = (bounds[0]+bounds[1])/2.0
    radius = (bounds[1]-bounds[0])/2.0
    samples = 0.0
    for i in range(size):
        samples += 1.0
    angle = 0.5
    for j in range(size):
        x = cosine(angle*3.141592653589793/samples)
        angle += 1.0
        y = cosine(midpoint+radius*x)
        polynomials[0] = 1.0
        if size > 1:
            polynomials[1] = x
        for degree in range(2,size):
            polynomials[degree] = 2.0*x*polynomials[degree-1]-polynomials[degree-2]
        for k in range(size):
            sums[k] += polynomials[k]*y/samples
    for k in range(1,size):
        sums[k] *= 2.0
    return display(sums,size)`,
  go: `${precise.go}

func cosine(x float64) float64 {
    v := 1.0
    power := 1.0
    order := 1.0
    for order < 36.0 {
        power = -power*x*x/(order*(order+1.0))
        v += power
        order += 2.0
    }
    return v
}

func approximate(segment []float64, count int) string {
    terms := make([]float64,count)
    total := 0.0
    for i:=0; i<count; i++ {
        total += 1.0
    }
    odd := 1.0
    for sample:=0; sample<count; sample++ {
        u := cosine(1.5707963267948966*odd/total)
        odd += 2.0
        fx := cosine(((1.0-u)*segment[0]+(1.0+u)*segment[1])/2.0)
        terms[0] += fx/total
        a := 1.0
        b := u
        for k:=1; k<count; k++ {
            terms[k] += 2.0*fx*b/total
            c := u*b*2.0-a
            a = b
            b = c
        }
    }
    return display(terms,count)
}`,
  rust: `${precise.rust}

fn cosine(input: f64) -> f64 {
    let square = input*input;
    let mut value = 1.0;
    let mut k = 36.0;
    while k >= 2.0 {
        value = 1.0-square*value/(k*(k-1.0));
        k -= 2.0;
    }
    return value;
}

fn approximate(domain: Vec<f64>, order: i64) -> String {
    let mut result = vec![0.0; order as usize];
    let mut length = 0.0;
    for _step in 0..order {
        length += 1.0;
    }
    let mut start = 0.5;
    for _point in 0..order {
        let t = cosine(start*3.141592653589793/length);
        start += 1.0;
        let arg = (domain[0]+domain[1]+(domain[1]-domain[0])*t)/2.0;
        let mut current = cosine(arg)/length;
        let mut previous = t*current;
        for i in 0..order {
            result[i as usize] += current;
            let temp = 2.0*t*current-previous;
            previous = current;
            current = temp;
        }
    }
    for i in 1..order {
        result[i as usize] *= 2.0;
    }
    return display(result,order);
}`,
};
