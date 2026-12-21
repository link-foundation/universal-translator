import { waves } from './haversine.mjs';
import { display, roots } from './matrix-output.mjs';

// Integrate over altitude in units of one density scale height. Substituting
// h=u² removes the singularity at the horizon. Two-point Gaussian quadrature
// avoids evaluating the endpoint where both numerator and denominator vanish.
function reference([a, z]) {
  const r = (6371000 + a) / 8500;
  const c = Math.cos((z * Math.PI) / 180);
  function integrand(u) {
    const h = u * u;
    return (
      (2 * u * Math.exp(-h) * (r + h)) /
      Math.sqrt((r * c) ** 2 + 2 * r * h + h * h)
    );
  }
  const half = 1 / 1024;
  const shift = half / Math.sqrt(3);
  let total = 0;
  for (let u = half; u < 8; u += 2 * half) {
    total += half * (integrand(u - shift) + integrand(u + shift));
  }
  return total.toFixed(5);
}
const rows = [0, 13700].flatMap((a) =>
  Array.from({ length: 19 }, (_, i) => [a, i * 5])
);

// Each program integrates along the ray instead. Normalize by the vertical
// column, cancel the density at the observer and set x=t² in scale heights.
// Even at 90 degrees the last point is over 42 scale heights above the start.
// Compute exp(-h) by range reduction followed by eight squarings.
export const airMass = {
  pageid: 13592,
  revision: 420786,
  inputs: rows.map((row) => [row]),
  realLists: true,
  name: 'airmass',
  expected: rows.map(reference),
  javascript: `${display.javascript}
${waves.javascript}
${roots.javascript}
function attenuation(h) {
  let value = 1.0;
  let order = 18.0;
  while (order > 0.0) {
    value = 1.0 - h*value/(256.0*order);
    order -= 1.0;
  }
  for (let k=0;k<8;k++) value *= value;
  return value;
}
function airmass(point) {
  const r = (6371000.0+point[0])/8500.0;
  const cosine = wave((90.0-point[1])*3.141592653589793/180.0);
  let total = 0.0;
  let t = 0.0;
  let weight = 2.0;
  for (let k=1;k<=2048;k++) {
    t += 0.0078125;
    weight = 6.0-weight;
    if (k===2048) weight=1.0;
    const x = t*t;
    const rise = x*(x+2.0*r*cosine);
    const h = rise/(root(r*r+rise)+r);
    total += weight*t*attenuation(h);
  }
  return display([total/192.0],1);
}`,
  python: `${display.python}
${waves.python}
${roots.python}
def density(height):
    step = -height/256.0
    term = 1.0
    result = 1.0
    order = 1.0
    while order <= 18.0:
        term = term*step/order
        result += term
        order += 1.0
    for j in range(0,8):
        result = result*result
    return result

def airmass(location):
    radius = (6371000.0+location[0])/8500.0
    vertical = sine((90.0-location[1])*3.141592653589793/180.0)
    integral = 0.0
    u = 0.0
    for i in range(1,2049):
        u += 0.0078125
        distance = u*u
        height = square_root(radius*radius+distance*distance+2.0*radius*distance*vertical)-radius
        factor = 2.0
        if i%2 == 1:
            factor = 4.0
        if i == 2048:
            factor = 1.0
        integral += u*factor*density(height)
    return display([integral/192.0],1)`,
  go: `${display.go}
${waves.go}
${roots.go}
func attenuation(h float64) float64 {
    p := 1.0
    j := 18.0
    for j > 0.0 {
        p = 1.0 - p*h/(256.0*j)
        j -= 1.0
    }
    for k := 0; k < 8; k++ { p *= p }
    return p
}
func airmass(view []float64) string {
    radius := (6371000.0+view[0])/8500.0
    cosine := wave((90.0-view[1])*3.141592653589793/180.0)
    u := 0.0
    sum := 0.0
    for i := 1; i <= 2048; i++ {
        u += 0.0078125
        x := u*u
        delta := x*x+2.0*x*radius*cosine
        height := delta/(sqrt(radius*radius+delta)+radius)
        m := 2.0
        if i%2 != 0 { m=4.0 }
        if i == 2048 { m=1.0 }
        sum += m*u*attenuation(height)
    }
    return display([]float64{sum/192.0},1)
}`,
  rust: `${display.rust}
${waves.rust}
${roots.rust}
fn decay(height: f64) -> f64 {
    let mut term = 1.0;
    let mut total = 1.0;
    let mut order = 1.0;
    while order <= 18.0 {
        term = -term*height/(256.0*order);
        total += term;
        order += 1.0;
    }
    for j in 0..8 { total = total*total; }
    return total;
}
fn airmass(point: Vec<f64>) -> String {
    let r = (point[0]+6371000.0)/8500.0;
    let projection = wave((90.0-point[1])*3.141592653589793/180.0);
    let mut sum = 0.0;
    let mut weight = 2.0;
    let mut t = 0.0;
    for k in 1..2049 {
        t += 0.0078125;
        let x = t*t;
        let h = positive_root(r*r + x*(x+2.0*r*projection)) - r;
        weight = 6.0-weight;
        if k == 2048 { weight=1.0; }
        sum += weight*t*decay(h);
    }
    return display(vec![sum/192.0],1);
}`,
};
