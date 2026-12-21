import { display, roots } from './matrix-output.mjs';

const twelve = (code) => code.replaceAll('100000.0', '1000000000000.0');

// The density is singular for k=1. Substitute x=t² in the integral
// before applying Simpson's rule, so even the first endpoint is finite.
function reference([degrees, values]) {
  const k = values.length === 1 ? degrees : values.length / 2 - 1;
  let x = values[0];
  if (values.length > 1) {
    const total = values.reduce((a, b) => a + b);
    const first = values.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b);
    x = values.reduce((sum, n, i) => {
      const expected =
        ((n + values[i ^ 1]) * (i % 2 === 0 ? first : total - first)) / total;
      return sum + (n - expected) ** 2 / expected;
    }, 0);
  }
  const gamma = [
    0,
    Math.sqrt(Math.PI),
    1,
    Math.sqrt(Math.PI) / 2,
    1,
    (3 * Math.sqrt(Math.PI)) / 4,
  ];
  const normalizer = 2 ** (k / 2) * gamma[k];
  const pdf = (x ** (k / 2 - 1) * Math.exp(-x / 2)) / normalizer;
  const h = Math.sqrt(x) / 4096;
  let area = 0;
  let compensation = 0;
  for (let i = 0; i <= 4096; i++) {
    const t = i * h;
    const weight = i === 0 || i === 4096 ? 1 : i % 2 === 0 ? 2 : 4;
    const term = weight * t ** (k - 1) * Math.exp((-t * t) / 2) - compensation;
    const next = area + term;
    compensation = next - area - term;
    area = next;
  }
  const cdf = (2 * area * h) / (3 * normalizer);
  return [x, pdf, cdf, 1 - cdf].map((n) => n.toFixed(12)).join(' ');
}

const inputs = Array.from({ length: 55 }, (_, i) => [
  Math.floor(i / 11) + 1,
  [i % 11],
]);
inputs.push(
  [3, [16]],
  [3, [32]],
  [0, [77, 23, 88, 12, 79, 21, 81, 19]],
  [0, [15, 5, 21, 9, 24, 16]],
  [0, [1, 1, 2, 2]]
);

// All four programs use the positive incomplete gamma series on 0 ≤ x ≤ 32.
// A single observation requests the distribution at x. Multiple rows
// give an on-time and delayed count per row and determine k as rows−1.
export const chiSquared = {
  pageid: 18204,
  revision: 420898,
  name: 'evaluate',
  inputs,
  realLists: true,
  expected: inputs.map(reference),
  javascript: `${twelve(display.javascript)}
${roots.javascript}
function density(k, x) {
    let factor = 0.5;
    let degree = 2;
    if (k % 2 === 1) {
        factor = 1.0/root(6.283185307179586*x);
        degree = 1;
    }
    let power = 2.0;
    if (degree === 1) power = 1.0;
    while (degree < k) {
        factor = factor*x/power;
        degree += 2;
        power += 2.0;
    }
    let growth = 1.0;
    let term = 1.0;
    let j = 1.0;
    while (j <= 96.0) {
        term = term*x/(2.0*j);
        growth += term;
        j += 1.0;
    }
    return factor/growth;
}
function cumulative(k,x) {
    if (x === 0.0) return 0.0;
    let a = 0.0;
    for (let i=0;i<k;i++) a+=0.5;
    let term = x*density(k,x)/a;
    let sum = term;
    for (let j=0;j<96;j++) {
        a += 1.0;
        term = term*x/(2.0*a);
        sum += term;
    }
    return sum;
}
function evaluate(degrees, data) {
    let x = data[0];
    let k = degrees;
    if (data.length > 1) {
        let first = 0.0;
        let second = 0.0;
        k = -1;
        for (let i=0;i<data.length;i+=2) {
            first += data[i];
            second += data[i+1];
            k++;
        }
        x = 0.0;
        for (let j=0;j<data.length;j+=2) {
            const row = data[j]+data[j+1];
            const a = first*row/(first+second);
            const b = second*row/(first+second);
            x += (data[j]-a)*(data[j]-a)/a + (data[j+1]-b)*(data[j+1]-b)/b;
        }
    }
    if (x===0.0 && k===1) return "0.000000000000 Infinity 0.000000000000 1.000000000000";
    let d = 0.0;
    if (x>0.0 || k===2) d = density(k,x);
    const probability = cumulative(k,x);
    return display([x,d,probability,1.0-probability],4);
}`,
  python: `${twelve(display.python)}
${roots.python}
def distribution(df, value):
    if value == 0.0:
        if df == 2:
            return [0.5, 0.0]
        return [0.0, 0.0]
    half = value * 0.5
    scale = 1.0
    divisor = 100.0
    while divisor > 0.0:
        scale = 1.0 + half * scale / divisor
        divisor -= 1.0
    pdf = 0.5 / scale
    shape = 1.0
    start = 2
    if df % 2 != 0:
        pdf = 0.5 / (square_root(3.141592653589793 * half) * scale)
        shape = 0.5
        start = 1
    while start < df:
        pdf *= half / shape
        shape += 1.0
        start += 2
    total = 1.0
    index = 100.0
    while index > 0.0:
        total = 1.0 + total * half / (shape + index)
        index -= 1.0
    return [pdf, value * pdf * total / shape]

def evaluate(degrees, cells):
    df = degrees
    value = cells[0]
    if len(cells) > 1:
        grand = 0.0
        column = [0.0, 0.0]
        for i in range(len(cells)):
            grand += cells[i]
            column[i%2] += cells[i]
        df = len(cells) // 2 - 1
        value = 0.0
        for row in range(df+1):
            subtotal = cells[2*row] + cells[2*row+1]
            for j in range(2):
                predicted = column[j] * subtotal / grand
                delta = cells[2*row+j] - predicted
                value += delta * delta / predicted
    if value == 0.0 and df == 1:
        return "0.000000000000 Infinity 0.000000000000 1.000000000000"
    pair = distribution(df, value)
    return display([value, pair[0], pair[1], 1.0-pair[1]], 4)`,
  go: `${twelve(display.go)}
${roots.go}
func probabilities(degrees int, x float64) []float64 {
    half := x / 2.0
    denominator := 1.0
    increment := 1.0
    for divisor := 1.0; divisor <= 104.0; divisor += 1.0 {
        increment *= half / divisor
        denominator += increment
    }
    shape := 1.0
    numerator := 0.5
    remaining := degrees
    if remaining % 2 == 1 {
        shape = 0.5
        numerator = 0.5 / sqrt(half * 3.141592653589793)
        remaining--
    } else {
        remaining -= 2
    }
    for remaining > 0 {
        numerator *= half / shape
        shape += 1.0
        remaining -= 2
    }
    scaled := numerator * x / shape
    accumulated := scaled
    for i := 1.0; i <= 104.0; i += 1.0 {
        scaled *= half / (shape + i)
        accumulated += scaled
    }
    return []float64{numerator / denominator, accumulated / denominator}
}
func evaluate(degrees int, observations []float64) string {
    x := observations[0]
    rows := len(observations) / 2
    df := degrees
    if rows > 0 {
        df = rows - 1
        left := 0.0
        total := 0.0
        for r := 0; r < rows; r++ {
            left += observations[2*r]
            total += observations[2*r] + observations[2*r+1]
        }
        proportion := left / total
        x = 0.0
        for s := 0; s < rows; s++ {
            sum := observations[2*s] + observations[2*s+1]
            diff := observations[2*s] - sum * proportion
            x += diff * diff / (sum * proportion * (1.0 - proportion))
        }
    }
    if x == 0.0 && df == 1 { return "0.000000000000 Infinity 0.000000000000 1.000000000000" }
    if x == 0.0 && df > 2 { return display([]float64{0.0,0.0,0.0,1.0},4) }
    pair := probabilities(df,x)
    return display([]float64{x,pair[0],pair[1],1.0-pair[1]},4)
}`,
  rust: `${twelve(display.rust)}
${roots.rust}
fn calculate(degrees: i64, point: f64) -> String {
    if point == 0.0 {
        if degrees == 1 { return String::from("0.000000000000 Infinity 0.000000000000 1.000000000000"); }
        let mut endpoint = 0.0;
        if degrees == 2 { endpoint = 0.5; }
        return display(vec![point,endpoint,0.0,1.0],4);
    }
    let z = point / 2.0;
    let mut shape = 0.0;
    for i in 0..degrees {
        shape += 0.5;
    }
    let mut divisor = shape - 1.0;
    let mut weight = 1.0;
    while divisor > 0.0 {
        weight = weight * z / divisor;
        divisor -= 1.0;
    }
    if degrees % 2 == 1 {
        weight /= positive_root(3.141592653589793*z);
    }
    let mut exp = 1.0;
    let mut series = 1.0;
    let mut j = 96.0;
    while j > 0.0 {
        exp = 1.0 + exp*z/j;
        series = 1.0 + series*z/(j+shape);
        j -= 1.0;
    }
    let pdf = weight/(2.0*exp);
    let cdf = series*z*weight/(shape*exp);
    return display(vec![point,pdf,cdf,1.0-cdf],4);
}
fn evaluate(degrees: i64, observed: Vec<f64>) -> String {
    if observed.len() == 1 { return calculate(degrees,observed[0]); }
    let n = observed.len() as i64;
    let mut first = 0.0;
    let mut last = 0.0;
    let mut rows = 0;
    while 2*rows < n {
        first += observed[(2*rows) as usize];
        last += observed[(2*rows+1) as usize];
        rows += 1;
    }
    let mut statistic = 0.0;
    for i in 0..rows {
        let ontime = observed[(2*i) as usize];
        let late = observed[(2*i+1) as usize];
        let scale = (ontime+late)/(first+last);
        let u = ontime - first*scale;
        let v = late - last*scale;
        statistic += (u*u/first+v*v/last)/scale;
    }
    return calculate(rows-1,statistic);
}`,
};
