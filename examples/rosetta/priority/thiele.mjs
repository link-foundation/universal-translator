import { display } from './matrix-output.mjs';

// The first triple gives the three identities from the task. Use native
// inverse functions only in the oracle. The programs compute both the
// 32-row table and the reciprocal differences from scratch.
const queries = [
  [0.5, 0.5, 1],
  [0, 1, 0],
  [0.75, 0.25, 1.5],
  [0.125, 0.875, 0.375],
];
export const thiele = {
  pageid: 5873,
  revision: 413947,
  name: 'identities',
  realLists: true,
  inputs: queries.map((query) => [query]),
  expected: queries.map(([a, b, c]) =>
    [6 * Math.asin(a), 3 * Math.acos(b), 4 * Math.atan(c)]
      .map((x) => x.toFixed(5))
      .join(' ')
  ),
  javascript: `${display.javascript}

function inverse(x, target) {
  const rho = new Array(1024).fill(0.0);
  let angle = 0.0;
  for (let i = 0; i < 32; i++) {
    rho[i] = angle;
    if (x[i] === target) {
      return angle;
    }
    angle += 0.05;
  }
  for (let k = 1; k < 32; k++) {
    const base = k*32;
    for (let j = 0; j < 32-k; j++) {
      const delta = rho[base-31+j] - rho[base-32+j];
      rho[base+j] = (x[j+k]-x[j])/delta;
      if (k > 1) {
        rho[base+j] += rho[base-63+j];
      }
    }
  }
  let rest = 0.0;
  let order = 31;
  while (order > 0) {
    let coefficient = rho[order*32];
    if (order > 1) {
      coefficient -= rho[(order-2)*32];
    }
    order--;
    rest = (target-x[order]) / (coefficient+rest);
  }
  return rho[0] + rest;
}

function identities(query) {
  const sine = new Array(32).fill(0.0);
  const cosine = new Array(32).fill(0.0);
  const tangent = new Array(32).fill(0.0);
  let x = 0.0;
  for (let i = 0; i < 32; i++) {
    let odd = x;
    let even = 1.0;
    let degree = 2.0;
    sine[i] = odd;
    cosine[i] = even;
    while (degree <= 30.0) {
      odd = -odd*x*x / (degree*(degree+1.0));
      even = -even*x*x / (degree*(degree-1.0));
      sine[i] += odd;
      cosine[i] += even;
      degree += 2.0;
    }
    tangent[i] = sine[i] / cosine[i];
    x += 0.05;
  }
  const answer = new Array(3).fill(0.0);
  answer[0] = 6.0*inverse(sine,query[0]);
  answer[1] = 3.0*inverse(cosine,query[1]);
  answer[2] = 4.0*inverse(tangent,query[2]);
  return display(answer,3);
}`,
  python: `${display.python}

def inverse(column, argument):
    previous = [0.0] * 32
    older = [0.0] * 32
    coefficient = [0.0] * 32
    t = 0.0
    for pos in range(32):
        if column[pos] == argument:
            return t
        previous[pos] = t
        t += 0.05
    for order in range(1,32):
        row = [0.0] * 32
        for start in range(32-order):
            row[start] = older[start+1] + (column[start+order]-column[start])/(previous[start+1]-previous[start])
        coefficient[order] = row[0]-older[0]
        for offset in range(32-order):
            older[offset] = previous[offset]
            previous[offset] = row[offset]
    divisor = coefficient[31]
    j = 30
    while j > 0:
        divisor = coefficient[j] + (argument-column[j])/divisor
        j -= 1
    return (argument-column[0])/divisor

def identities(inputs):
    sines = [0.0] * 32
    cosines = [0.0] * 32
    tangents = [0.0] * 32
    angle = 0.0
    for point in range(32):
        s = 1.0
        c = 1.0
        power = 30.0
        while power >= 2.0:
            s = 1.0 - s*angle*angle/((power+1.0)*power)
            c = 1.0 - c*angle*angle/(power*(power-1.0))
            power -= 2.0
        sines[point] = angle*s
        cosines[point] = c
        tangents[point] = angle*s/c
        angle += 0.05
    values = [0.0] * 3
    values[0] = inverse(sines, inputs[0])*6.0
    values[1] = inverse(cosines, inputs[1])*3.0
    values[2] = inverse(tangents, inputs[2])*4.0
    return display(values, 3)`,
  go: `${display.go}

func inverse(nodes []float64, value float64) float64 {
    differences := make([]float64, 64)
    factors := make([]float64, 32)
    angle := 0.0
    for i := 0; i < 32; i++ {
        if nodes[i] == value {
            return angle
        }
        differences[i] = angle
        angle += 0.05
    }
    source := 0
    for step := 1; step < 32; step++ {
        dest := 32-source
        old := differences[dest]
        for left := 0; left < 32-step; left++ {
            change := differences[source+left]-differences[source+left+1]
            differences[dest+left] = (nodes[left]-nodes[left+step])/change + differences[dest+left+1]
        }
        factors[step] = differences[dest]-old
        source = dest
    }
    fraction := 0.0
    level := 31
    for level > 0 {
        fraction = (value-nodes[level-1])/(factors[level]+fraction)
        level--
    }
    return fraction
}

func identities(points []float64) string {
    sn := make([]float64, 32)
    cs := make([]float64, 32)
    tn := make([]float64, 32)
    t := 0.0
    for j := 0; j < 32; j++ {
        sn[j] = t
        cs[j] = 1.0
        term := 1.0
        k := 2.0
        for k <= 30.0 {
            term = -term*t*t/(k*(k-1.0))
            cs[j] += term
            sn[j] += term*t/(k+1.0)
            k += 2.0
        }
        tn[j] = sn[j]/cs[j]
        t += 0.05
    }
    result := make([]float64, 3)
    result[0] = 6.0*inverse(sn, points[0])
    result[1] = 3.0*inverse(cs, points[1])
    result[2] = 4.0*inverse(tn, points[2])
    return display(result, 3)
}`,
  rust: `${display.rust}

fn inverse(inputs: Vec<f64>, point: f64) -> f64 {
    let mut table = vec![0.0; 1024];
    let mut angle = 0.0;
    for end in 0..32 {
        if inputs[end as usize] == point {
            return angle;
        }
        let base = 32*end;
        table[base as usize] = angle;
        angle += 0.05;
        for order in 1..(end+1) {
            let at = base+order;
            let numerator = inputs[end as usize] - inputs[(end-order) as usize];
            let denominator = table[(at-1) as usize] - table[(at-33) as usize];
            let mut entry = numerator/denominator;
            if order >= 2 {
                entry += table[(at-34) as usize];
            }
            table[at as usize] = entry;
        }
    }
    let mut tail = 0.0;
    let mut n = 31;
    while n > 0 {
        let mut divisor = table[(33*n) as usize];
        if n >= 2 {
            divisor -= table[(33*(n-2)) as usize];
        }
        tail = (point-inputs[(n-1) as usize])/(divisor+tail);
        n -= 1;
    }
    return tail;
}

fn identities(arguments: Vec<f64>) -> String {
    let mut sine = vec![0.0; 32];
    let mut cosine = vec![0.0; 32];
    let mut tangent = vec![0.0; 32];
    let mut x = 0.0;
    for index in 0..32 {
        let mut a = x;
        let mut b = 1.0;
        let mut k = 1.0;
        while k <= 31.0 {
            sine[index as usize] += a;
            cosine[index as usize] += b;
            b = -a*x/(k+1.0);
            a = b*x/(k+2.0);
            k += 2.0;
        }
        tangent[index as usize] = sine[index as usize]/cosine[index as usize];
        x += 0.05;
    }
    let mut out = vec![0.0; 3];
    out[0] = inverse(sine, arguments[0])*6.0;
    out[1] = inverse(cosine, arguments[1])*3.0;
    out[2] = inverse(tangent, arguments[2])*4.0;
    return display(out, 3);
}`,
};
