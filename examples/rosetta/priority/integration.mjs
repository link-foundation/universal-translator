import { display } from './matrix-output.mjs';

// The identity has an exact midpoint sum. For the other functions
// independently integrate each panel, using endpoint and midpoint weights.
function reference([kind, [a, b, n]]) {
  const h = (b - a) / n;
  const exact = (b * b - a * a) / 2;
  const bias = ((b - a) * h) / 2;
  const values = [exact - bias, exact + bias, exact, exact, exact];
  if (kind !== 0) {
    values.fill(0);
    const f = kind === 1 ? (x) => x ** 3 : (x) => 1 / x;
    for (let k = 0; k < n; k++) {
      const l = f(a + h * k);
      const r = f(a + h * (k + 1));
      const m = f(a + h * (k + 0.5));
      [l, r, m, (l + r) / 2, (l + 4 * m + r) / 6].forEach((value, i) => {
        values[i] += value * h;
      });
    }
  }
  return values.map((x) => x.toFixed(6)).join(' ');
}

const inputs = [
  [1, [0, 1, 100]],
  [2, [1, 100, 1000]],
  [0, [0, 5000, 5000000]],
  [0, [0, 6000, 6000000]],
  [1, [-2, 3, 1]],
  [1, [2, -1, 7]],
  [2, [3, 3, 3]],
];
const six = (text) => text.replaceAll('100000.0', '1000000.0');

// Evaluate each interior sample only once for all five rules. Compute
// positions from the panel index to avoid a drifting right endpoint.
export const integration = {
  pageid: 796,
  revision: 417845,
  name: 'integrate',
  realLists: true,
  inputs,
  expected: inputs.map(reference),
  javascript: `${six(display.javascript)}

function linear(x) {
    return x * 1.0;
}
function cubic(x) {
    return x*x*x;
}
function inverse(x) {
    return 1.0/x;
}
function quadrature(f, a, b, count) {
    const h = (b-a)/count;
    let middle = f(a+h*0.5);
    let inside = 0.0;
    let i = 1.0;
    while (i < count) {
        const x = a+i*h;
        inside += f(x);
        middle += f(x+h*0.5);
        i += 1.0;
    }
    const left = h*(f(a)+inside);
    const right = h*(f(b)+inside);
    const mid = h*middle;
    const trap = (left+right)*0.5;
    const simpson = (trap+2.0*mid)/3.0;
    return display([left,right,mid,trap,simpson],5);
}
function integrate(kind, limits) {
    const a=limits[0];
    const b=limits[1];
    const count=limits[2];
    if (kind===1) return quadrature(cubic,a,b,count);
    if (kind===2) return quadrature(inverse,a,b,count);
    return quadrature(linear,a,b,count);
}`,
  python: `${six(display.python)}

def identity(t):
    return t*1.0
def cube(t):
    return t*t*t
def reciprocal(t):
    return 1.0/t
def estimates(fn, lower, upper, panels):
    step = (upper-lower)/panels
    interior = 0.0
    centers = 0.0
    k = 0.0
    while k < panels:
        centers += fn(lower+step*(k+0.5))
        k += 1.0
        if k < panels:
            interior += fn(lower+step*k)
    first = fn(lower)
    last = fn(upper)
    trapezium = step*(interior+(first+last)/2.0)
    composite = step*(first+last+4.0*centers+2.0*interior)/6.0
    return display([step*(first+interior),step*(last+interior),step*centers,trapezium,composite],5)
def integrate(choice, data):
    if choice == 0:
        return estimates(identity,data[0],data[1],data[2])
    if choice == 1:
        return estimates(cube,data[0],data[1],data[2])
    return estimates(reciprocal,data[0],data[1],data[2])`,
  go: `${six(display.go)}

func straight(x float64) float64 {
    return x*1.0
}
func cube(x float64) float64 {
    return x*x*x
}
func reciprocal(x float64) float64 {
    return 1.0/x
}
func sample(fn func(float64) float64, a float64, b float64, n float64) string {
    delta := (b-a)/n
    inner := 0.0
    midpoints := fn(b-delta*0.5)
    k := 1.0
    for k < n {
        inner += fn(a+delta*k)
        midpoints += fn(a+delta*(k-0.5))
        k += 1.0
    }
    left := (inner+fn(a))*delta
    right := (inner+fn(b))*delta
    midpoint := midpoints*delta
    trapezoid := 0.5*(left+right)
    composite := (left+right+4.0*midpoint)/6.0
    return display([]float64{left,right,midpoint,trapezoid,composite},5)
}
func integrate(code int, v []float64) string {
    if code == 2 {
        return sample(reciprocal,v[0],v[1],v[2])
    }
    if code == 1 {
        return sample(cube,v[0],v[1],v[2])
    }
    return sample(straight,v[0],v[1],v[2])
}`,
  rust: `${six(display.rust)}

fn line(t: f64) -> f64 {
    return 1.0*t;
}
fn third_power(t: f64) -> f64 {
    return t*t*t;
}
fn invert(t: f64) -> f64 {
    return 1.0/t;
}
fn rules(f: std::rc::Rc<dyn Fn(f64) -> f64>, start: f64, end: f64, steps: f64) -> String {
    let width = (end-start)/steps;
    let mut total = 0.0;
    let mut half = 0.0;
    let mut index = 0.0;
    while index < steps {
        if index > 0.0 {
            total += f(start+width*index);
        }
        half += f(start+width*(index+0.5));
        index += 1.0;
    }
    let lower = f(start);
    let upper = f(end);
    let trapezium = width*(lower+upper+2.0*total)*0.5;
    let midpoint = width*half;
    let weighted = (2.0*midpoint+trapezium)/3.0;
    return display(vec![width*(total+lower),width*(total+upper),midpoint,trapezium,weighted],5);
}
fn integrate(method: i64, v: Vec<f64>) -> String {
    let low = v[0];
    let high = v[1];
    let count = v[2];
    if method == 1 {
        return rules(std::rc::Rc::new(third_power),low,high,count);
    }
    if method == 2 {
        return rules(std::rc::Rc::new(invert),low,high,count);
    }
    return rules(std::rc::Rc::new(line),low,high,count);
}`,
};
