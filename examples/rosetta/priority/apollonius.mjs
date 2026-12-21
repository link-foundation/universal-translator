import assert from 'node:assert/strict';
import { display, roots, rows } from './matrix-output.mjs';

// Each input is three triples (x, y, signed radius). A positive radius
// asks for external tangency. Negative radii ask for internal tangency.
// Construct examples from known tangency distances, independently of
// the line/cone intersection used by the solvers.
const samples = [
  [
    [0, 0, 1, 4, 0, 1, 0, 3, 1],
    [2, 1.5, 1.5],
  ],
  [
    [0, 0, -1, 4, 0, -1, 0, 3, -1],
    [2, 1.5, 3.5],
  ],
  [
    [7, 2, 1, 1, 9, 2, -7, 2, 3],
    [1, 2, 5],
  ],
  [
    // Two solutions. For t = radius - 5, subtraction gives x = 1+t/7,
    // y = 2+9t/7. The first distance gives t(33t-672) = 0.
    [7, 2, 1, 1, 5, -2, -7, 2, 3],
    [43 / 11, 310 / 11, 279 / 11],
  ],
  [
    [0, 0, 2, 3, 0, 3, -3, 0, 3],
    [0, -4, 2],
  ],
  [
    [0, 0, 0.5, 5, 0, 3.5, 0, 5, 4.5],
    [559 / 560, 41 / 420, 169 / 336],
  ],
  [[0, 0, 1, 1, 0, 4, 0, 10, 1], null],
  [[0, 0, 4, 4, 0, 4, 0, 3, 4], null],
  [[0, 0, 1, 1, 0, 1, 2, 0, 1], null],
];
for (const [circles, answer] of samples) {
  if (answer) {
    const [x, y, r] = answer;
    for (const i of [0, 3, 6]) {
      const distance = Math.hypot(x - circles[i], y - circles[i + 1]);
      assert.ok(Math.abs(distance - Math.abs(r + circles[i + 2])) < 1e-10);
    }
  }
}

// Subtract the first squared distance equation from the second and
// third. The resulting two planes intersect along a line in (x,y,r).
// In coordinates relative to (x1,y1,-r1), the first equation is a cone.
// Pick the larger positive radius, breaking ties along the cross product.
// "none" reports no isolated positive solution for the chosen signs.
export const apollonius = {
  pageid: 5466,
  revision: 419360,
  name: 'tangent',
  realLists: true,
  inputs: samples.map(([circles]) => [circles]),
  expected: samples.map(([, answer]) => (answer ? rows([answer]) : 'none')),
  javascript: `${display.javascript}
${roots.javascript}
function tangent(circles) {
  let ax = circles[3]-circles[0];
  let ay = circles[4]-circles[1];
  let ar = circles[5]-circles[2];
  let bx = circles[6]-circles[0];
  let by = circles[7]-circles[1];
  let br = circles[8]-circles[2];
  let dx = ay*br-ar*by;
  let dy = ar*bx-ax*br;
  let dz = ax*by-ay*bx;
  let norm = dx*dx+dy*dy+dz*dz;
  if (norm === 0.0) {
    return "none";
  }
  let aa = ax*ax+ay*ay+ar*ar;
  let bb = bx*bx+by*by+br*br;
  let ab = ax*bx+ay*by+ar*br;
  let u = 0.5*aa-ar*ar;
  let v = 0.5*bb-br*br;
  let first = (bb*u-ab*v)/norm;
  let second = (aa*v-ab*u)/norm;
  let x = first*ax+second*bx;
  let y = first*ay+second*by;
  let z = first*ar+second*br;
  let a = dx*dx+dy*dy-dz*dz;
  let b = x*dx+y*dy-z*dz;
  let c = x*x+y*y-z*z;
  let t = 0.0;
  if (a === 0.0) {
    if (b === 0.0) {
      return "none";
    }
    t = -c/(2.0*b);
  } else {
    let discriminant = b*b-a*c;
    if (discriminant < 0.0) {
      return "none";
    }
    t = -b/a;
    if (discriminant > 0.0) {
      let shift = root(discriminant)/a;
      if (shift < 0.0) {
        shift = -shift;
      }
      if (dz < 0.0) {
        t -= shift;
      } else {
        t += shift;
      }
    }
  }
  let radius = z+t*dz-circles[2];
  if (radius <= 0.0) {
    return "none";
  }
  return display([x+t*dx+circles[0],y+t*dy+circles[1],radius],3);
}`,
  python: `${display.python}
${roots.python}
def tangent(data):
    u = data[3] - data[0]
    v = data[4] - data[1]
    w = data[5] - data[2]
    p = data[6] - data[0]
    q = data[7] - data[1]
    s = data[8] - data[2]
    m = v*s - w*q
    n = w*p - u*s
    k = u*q - v*p
    size = m*m + n*n + k*k
    if size == 0.0:
        return "none"
    h = (u*u + v*v - w*w) / (2.0*size)
    j = (p*p + q*q - s*s) / (2.0*size)
    x = h*(q*k-s*n) + j*(n*w-k*v)
    y = h*(s*m-p*k) + j*(k*u-m*w)
    z = h*(p*n-q*m) + j*(m*v-n*u)
    slope = m*m + n*n - k*k
    linear = 2.0*(x*m + y*n - z*k)
    constant = x*x + y*y - z*z
    step = 0.0
    if slope != 0.0:
        delta = linear*linear - 4.0*slope*constant
        if delta < 0.0:
            return "none"
        offset = 0.0
        if delta > 0.0:
            offset = square_root(delta)
        step = (offset-linear)/(2.0*slope)
        other = (-linear-offset)/(2.0*slope)
        if other*k > step*k or (k == 0.0 and other > step):
            step = other
    else:
        if linear == 0.0:
            return "none"
        step = -constant/linear
    result = z + k*step - data[2]
    if result <= 0.0:
        return "none"
    return display([data[0]+x+m*step, data[1]+y+n*step, result], 3)`,
  go: `${display.go}
${roots.go}
func tangent(values []float64) string {
    x1 := values[3]-values[0]
    y1 := values[4]-values[1]
    z1 := values[5]-values[2]
    x2 := values[6]-values[0]
    y2 := values[7]-values[1]
    z2 := values[8]-values[2]
    i := y1*z2-y2*z1
    j := x2*z1-x1*z2
    k := x1*y2-x2*y1
    d := i*i+j*j+k*k
    if d == 0.0 {
        return "none"
    }
    left := x1*x1+y1*y1+z1*z1
    right := x2*x2+y2*y2+z2*z2
    both := x1*x2+y1*y2+z1*z2
    h := left/2.0-z1*z1
    l := right/2.0-z2*z2
    f := (h*right-l*both)/d
    g := (l*left-h*both)/d
    x := x1*f+x2*g
    y := y1*f+y2*g
    z := z1*f+z2*g
    a := d-2.0*k*k
    b := x*i+y*j-z*k
    c := x*x+y*y-z*z
    t := 0.0
    if a == 0.0 {
        if b == 0.0 {
            return "none"
        }
        t = -0.5*c/b
    } else {
        square := b*b-a*c
        if square < 0.0 {
            return "none"
        }
        t = -b/a
        if square > 0.0 {
            radius := sqrt(square/(a*a))
            if k >= 0.0 {
                t += radius
            } else {
                t -= radius
            }
        }
    }
    r := z+k*t-values[2]
    if r <= 0.0 {
        return "none"
    }
    return display([]float64{values[0]+x+i*t, values[1]+y+j*t, r}, 3)
}`,
  rust: `${display.rust}
${roots.rust}
fn tangent(triples: Vec<f64>) -> String {
    let a = triples[3]-triples[0];
    let b = triples[4]-triples[1];
    let c = triples[5]-triples[2];
    let d = triples[6]-triples[0];
    let e = triples[7]-triples[1];
    let f = triples[8]-triples[2];
    let u = b*f-c*e;
    let v = c*d-a*f;
    let w = a*e-b*d;
    let squared = u*u+v*v+w*w;
    if squared == 0.0 {
        return String::from("none");
    }
    let h = (a*a+b*b-c*c)/2.0;
    let k = (d*d+e*e-f*f)/2.0;
    let x = ((e*w-f*v)*h+(v*c-w*b)*k)/squared;
    let y = ((f*u-d*w)*h+(w*a-u*c)*k)/squared;
    let z = ((d*v-e*u)*h+(u*b-v*a)*k)/squared;
    let alpha = u*u+v*v-w*w;
    let beta = x*u+y*v-z*w;
    let gamma = x*x+y*y-z*z;
    let mut t = 0.0;
    if alpha != 0.0 {
        let scale = beta*beta-alpha*gamma;
        if scale < 0.0 {
            return String::from("none");
        }
        let mut shift = 0.0;
        if scale > 0.0 {
            shift = positive_root(scale);
        }
        if alpha < 0.0 {
            shift = -shift;
        }
        if w < 0.0 {
            shift = -shift;
        }
        t = (shift-beta)/alpha;
    } else {
        if beta == 0.0 {
            return String::from("none");
        }
        t = -gamma/(beta+beta);
    }
    let radius = t*w+z-triples[2];
    if radius <= 0.0 {
        return String::from("none");
    }
    return display(vec![triples[0]+x+t*u, triples[1]+y+t*v, radius], 3);
}`,
};
