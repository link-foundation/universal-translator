import { fixedDisplay, roots } from './matrix-output.mjs';

const first = [3, 4, 1, 2.1];
const second = [490.2, 340, 433.9];
const inputs = [
  [first, second],
  [second, first],
  [
    [1, 2, 3],
    [0, 4],
  ],
  [
    [2, 2],
    [1, 4, 5, 6],
  ],
  [
    [1, 3],
    [2, 4],
  ],
  [
    [2, 4, 8, 10],
    [2, 4, 8, 10.001],
  ],
  [
    [-12, -9, -8, -5, -4],
    [-1, 2, 6],
  ],
];

// Independently integrate the Student density after t = sqrt(df) * cot(angle).
// Warping angle by a fourth power smooths the endpoint for fractional df.
function reference([left, right]) {
  const mean = (xs) => xs.reduce((sum, x) => sum + x) / xs.length;
  const weight = (xs) =>
    xs.reduce((v, x) => v + (x - mean(xs)) ** 2, 0) /
    (xs.length * (xs.length - 1));
  const u = weight(left);
  const v = weight(right);
  const df =
    (u + v) ** 2 / ((u * u) / (left.length - 1) + (v * v) / (right.length - 1));
  const t = Math.abs(mean(left) - mean(right)) / Math.sqrt(u + v);
  const area = (end) => {
    let sum = 0;
    for (let k = 1; k <= 2048; k++) {
      const z = k / 2048;
      const factor = k === 2048 ? 1 : k % 2 === 1 ? 4 : 2;
      sum += factor * z ** 3 * Math.sin(end * z ** 4) ** (df - 1);
    }
    return sum * end;
  };
  return (area(Math.atan2(Math.sqrt(df), t)) / area(Math.PI / 2)).toFixed(10);
}

// Each program evaluates the shorter incomplete beta integral using
// B_x(a,b) = x^a (1-x)^b F(a,b,x). F has positive terms for x <= 1/2.
// Split the normalizing integral at 1/2. This avoids separate gamma values.
// Both samples have at least two observations and at least one varies.
const precise = fixedDisplay(10);
export const welch = {
  pageid: 10646,
  revision: 420950,
  name: 'welch',
  inputs,
  realLists: true,
  expected: inputs.map(reference),
  javascript: `${precise.javascript}
${roots.javascript}
function series(a,b,x) {
  let term = 1.0/a;
  let sum = term;
  let k = 0.0;
  while (term > sum*0.0000000000000001) {
    term = term*x*(a+b+k)/(a+1.0+k);
    sum += term;
    k += 1.0;
  }
  return sum;
}
function power(x,a) {
  let base = x;
  let part = a;
  let result = 1.0;
  while (part >= 1.0) {
    result *= x;
    part -= 1.0;
  }
  for (let i=0; i<54; i++) {
    base = root(base);
    part *= 2.0;
    if (part >= 1.0) {
      result *= base;
      part -= 1.0;
    }
  }
  return result;
}
function welch(xs,ys) {
  let n = 0.0;
  let m = 0.0;
  let left = 0.0;
  let right = 0.0;
  for (const x of xs) {
    n += 1.0;
    left += x;
  }
  for (const y of ys) {
    m += 1.0;
    right += y;
  }
  const delta = left/n-right/m;
  if (delta === 0.0) return display([1.0],1);
  let u = 0.0;
  let v = 0.0;
  for (const x of xs) u += (x-left/n)*(x-left/n);
  for (const y of ys) v += (y-right/m)*(y-right/m);
  u = u/(n*(n-1.0));
  v = v/(m*(m-1.0));
  const t = delta*delta/(u+v);
  const degrees = (u+v)*(u+v)/(u*u/(n-1.0)+v*v/(m-1.0));
  const a = degrees*0.5;
  const x = degrees/(degrees+t);
  const y = t/(degrees+t);
  const norm = series(a,0.5,0.5)+series(0.5,a,0.5);
  const scale = power(2.0*x,a)*root(2.0*y)/norm;
  let p = 0.0;
  if (x <= y) {
    p = scale*series(a,0.5,x);
  } else {
    p = 1.0-scale*series(0.5,a,y);
  }
  return display([p],1);
}`,
  python: `${precise.python}
${roots.python}
def integral(a,b,x):
    total = 0.0
    add = 1.0
    j = a
    while add > 0.0000000000000001*total:
        total += add
        add = add*(j+b)*x/(j+1.0)
        j += 1.0
    return total/a

def raise_to(value,exponent):
    multiplier = value
    step = 1.0
    answer = 1.0
    while step > 0.00000000000000001:
        while exponent >= step:
            answer *= multiplier
            exponent -= step
        step *= 0.5
        multiplier = square_root(multiplier)
    return answer

def welch(first,second):
    n = 0.0
    avg = 0.0
    for z in first:
        n += 1.0
        avg += z
    avg = avg/n
    m = 0.0
    other = 0.0
    for z in second:
        m += 1.0
        other += z
    other = other/m
    if avg == other:
        return display([1.0],1)
    left = 0.0
    right = 0.0
    for z in first:
        left += (z-avg)*(z-avg)
    for z in second:
        right += (z-other)*(z-other)
    left = left/n/(n-1.0)
    right = right/m/(m-1.0)
    variance = left+right
    df = variance*variance/(left*left/(n-1.0)+right*right/(m-1.0))
    squared = (avg-other)*(avg-other)/variance
    shape = df/2.0
    low = df/(squared+df)
    high = squared/(squared+df)
    factor = square_root(2.0*high)*raise_to(2.0*low,shape)
    factor = factor/(integral(0.5,shape,0.5)+integral(shape,0.5,0.5))
    if low > 0.5:
        return display([1.0-factor*integral(0.5,shape,high)],1)
    return display([factor*integral(shape,0.5,low)],1)`,
  go: `${precise.go}
${roots.go}
func partial(p float64, q float64, r float64) float64 {
    series := 1.0
    value := 1.0
    k := p
    for value > series*0.0000000000000001 {
        value = value*r*(k+q)/(k+1.0)
        series += value
        k += 1.0
    }
    return series/p
}
func factor(base float64, degree float64) float64 {
    unit := 1.0
    weight := base
    acc := 1.0
    for j:=0; j<55; j++ {
        for degree >= unit {
            acc *= weight
            degree -= unit
        }
        weight = sqrt(weight)
        unit = unit*0.5
    }
    return acc
}
func welch(x []float64, y []float64) string {
    sx := 0.0
    sy := 0.0
    nx := 0.0
    ny := 0.0
    for _, item := range x {
        sx += item
        nx += 1.0
    }
    for _, item := range y {
        sy += item
        ny += 1.0
    }
    dx := sx/nx
    dy := sy/ny
    if dx == dy {
        return display([]float64{1.0},1)
    }
    vx := 0.0
    vy := 0.0
    for _, item := range x {
        vx += (item-dx)*(item-dx)
    }
    for _, item := range y {
        vy += (item-dy)*(item-dy)
    }
    vx = vx/((nx-1.0)*nx)
    vy = vy/((ny-1.0)*ny)
    denom := vx*vx/(nx-1.0)+vy*vy/(ny-1.0)
    freedom := (vx+vy)*(vx+vy)/denom
    a := freedom/2.0
    t := (dx-dy)*(dx-dy)/(vx+vy)
    ratio := freedom/(freedom+t)
    complement := t/(freedom+t)
    top := factor(ratio*2.0,a)*sqrt(complement*2.0)
    full := partial(a,0.5,0.5)+partial(0.5,a,0.5)
    result := 0.0
    if t >= freedom {
        result = top*partial(a,0.5,ratio)/full
    } else {
        result = 1.0-top*partial(0.5,a,complement)/full
    }
    return display([]float64{result},1)
}`,
  rust: `${precise.rust}
${roots.rust}
fn part(a: f64, b: f64, x: f64) -> f64 {
    let mut sum = 1.0/a;
    let mut increment = sum;
    let mut order = a;
    while increment > 0.0000000000000001*sum {
        increment = increment*(order+b)*x/(order+1.0);
        sum += increment;
        order += 1.0;
    }
    return sum;
}
fn raise(value: f64, power: f64) -> f64 {
    let mut base = value;
    let mut rest = power;
    let mut answer = 1.0;
    while rest >= 1.0 {
        answer *= value;
        rest -= 1.0;
    }
    let mut bit = 0.5;
    for _i in 0..54 {
        base = positive_root(base);
        if rest >= bit {
            answer *= base;
            rest -= bit;
        }
        bit *= 0.5;
    }
    return answer;
}
fn welch(first: Vec<f64>, second: Vec<f64>) -> String {
    let mut n = 0.0;
    let mut m = 0.0;
    let mut x = 0.0;
    let mut y = 0.0;
    for i in 0..first.len() as i64 {
        x += first[i as usize];
        n += 1.0;
    }
    for j in 0..second.len() as i64 {
        y += second[j as usize];
        m += 1.0;
    }
    let delta = x/n-y/m;
    if delta == 0.0 {
        return display(vec![1.0],1);
    }
    let mut v = 0.0;
    let mut w = 0.0;
    for i in 0..first.len() as i64 {
        let d = first[i as usize]-x/n;
        v += d*d;
    }
    for j in 0..second.len() as i64 {
        let d = second[j as usize]-y/m;
        w += d*d;
    }
    v = v/n/(n-1.0);
    w = w/m/(m-1.0);
    let freedom = (v+w)*(v+w)/(v*v/(n-1.0)+w*w/(m-1.0));
    let square = delta*delta/(v+w);
    let shape = 0.5*freedom;
    let xpart = freedom/(freedom+square);
    let ypart = square/(freedom+square);
    let scale = raise(xpart*2.0,shape)*positive_root(ypart*2.0);
    let normal = part(shape,0.5,0.5)+part(0.5,shape,0.5);
    if xpart <= ypart {
        return display(vec![scale*part(shape,0.5,xpart)/normal],1);
    }
    return display(vec![1.0-scale*part(0.5,shape,ypart)/normal],1);
}`,
};
