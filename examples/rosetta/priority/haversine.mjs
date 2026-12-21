import { display } from './matrix-output.mjs';

// Taylor series for arguments between -pi and pi.
export const waves = {
  javascript: `function wave(x) {
    let term = x;
    let sum = x;
    let k = 2.0;
    while (k <= 30.0) {
        term = -term*x*x/(k*(k+1.0));
        sum += term;
        k += 2.0;
    }
    return sum;
}`,
  python: `def sine(x):
    p = 1.0
    degree = 33.0
    while degree > 1.0:
        p = 1.0 - x*x*p/(degree*(degree-1.0))
        degree -= 2.0
    return p*x`,
  go: `func wave(t float64) float64 {
    z := t
    value := t
    den := 3.0
    for den < 34.0 {
        z = -z*t*t/((den-1.0)*den)
        value += z
        den += 2.0
    }
    return value
}`,
  rust: `fn wave(angle: f64) -> f64 {
    let square = angle*angle;
    let mut series = 1.0;
    let mut order = 32.0;
    while order >= 2.0 {
        series = 1.0-series*square/(order*(order+1.0));
        order -= 2.0;
    }
    return angle*series;
}`,
};

// The first two inputs use the published airport coordinates and both
// radii in the task. Also check the reverse, poles, wraparound and the
// singular endpoints. Use the cross and dot products for the oracle.
const points = [
  [36.12, -86.67, 33.94, -118.4, 6371],
  [36.12, -86.67, 33.94, -118.4, 6372.8],
  [33.94, -118.4, 36.12, -86.67, 6371],
  [0, 179.75, 0, -179.75, 6371],
  [90, 15, 0, -75, 6371],
  [10, 23, 10, 23, 6371],
  [0, 0, 0, 180, 6371],
  [-47, 0, 47, 179.999999, 6371],
  [-90, 12, 90, 35, 1],
];
function distance([lat1, lon1, lat2, lon2, r]) {
  const [a, b, t] = [lat1, lat2, lon2 - lon1].map((x) => (x * Math.PI) / 180);
  const x = Math.cos(b) * Math.sin(t);
  const y = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(t);
  const z = Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(t);
  return (r * Math.atan2(Math.hypot(x, y), z)).toFixed(5);
}

// For long arcs, use the distance to the antipode. Computing that
// haversine directly avoids subtracting two almost equal numbers.
export const haversine = {
  pageid: 8193,
  revision: 420153,
  name: 'haversine',
  realLists: true,
  inputs: points.map((args) => [args]),
  expected: points.map(distance),
  javascript: `${display.javascript}

${waves.javascript}

function haversine(pair) {
    const pi = 3.141592653589793;
    const a = pair[0]*pi/180.0;
    const b = pair[2]*pi/180.0;
    let dl = pair[3]-pair[1];
    if (dl < 0.0) dl = -dl;
    if (dl > 180.0) dl = 360.0-dl;
    const weight = wave(pi*0.5-a)*wave(pi*0.5-b);
    let u = wave((b-a)*0.5);
    let v = wave(dl*pi/360.0);
    let h = u*u+weight*v*v;
    const opposite = h > 0.5;
    if (opposite) {
        u = wave((a+b)*0.5);
        v = wave((180.0-dl)*pi/360.0);
        h = u*u+weight*v*v;
    }
    let low = 0.0;
    let high = pi*0.5;
    for (let i = 0; i < 56; i++) {
        const mid = (low+high)*0.5;
        const s = wave(mid*0.5);
        if (s*s < h) low = mid;
        else high = mid;
    }
    let angle = (low+high)*0.5;
    if (opposite) angle = pi-angle;
    return display([angle*pair[4]],1);
}`,
  python: `${display.python}

${waves.python}

def haversine(route):
    pi = 3.141592653589793
    unit = pi/360.0
    longitude = route[1]-route[3]
    if longitude < 0.0:
        longitude = -longitude
    if longitude > 180.0:
        longitude = 360.0-longitude
    factor = sine((90.0-route[0])*2.0*unit)*sine((90.0-route[2])*2.0*unit)
    dy = sine((route[2]-route[0])*unit)
    dx = sine(longitude*unit)
    target = dy*dy+factor*dx*dx
    offset = 0.0
    sign = 1.0
    if target > 0.5:
        sign = -1.0
        offset = pi
        dy = sine((route[2]+route[0])*unit)
        dx = sine((180.0-longitude)*unit)
        target = dy*dy+factor*dx*dx
    start = 0.0
    width = pi/4.0
    for bit in range(56):
        width *= 0.5
        trial = sine(start+width)
        if trial*trial < target:
            start += width
    return display([route[4]*(offset+sign*2.0*start)],1)`,
  go: `${display.go}

${waves.go}

func haversine(points []float64) string {
    pi := 3.141592653589793
    deg := pi/180.0
    lat := points[0]*deg
    endLat := points[2]*deg
    dx := points[3]-points[1]
    if dx < 0.0 {
        dx = -dx
    }
    if dx > 180.0 {
        dx = 360.0-dx
    }
    c := wave(0.5*pi-lat)*wave(0.5*pi-endLat)
    p := wave(0.5*(endLat-lat))
    q := wave(dx*deg*0.5)
    h := p*p+q*q*c
    far := h > 0.5
    if far {
        p = wave(0.5*(endLat+lat))
        q = wave((180.0-dx)*deg*0.5)
        h = p*p+q*q*c
    }
    left := 0.0
    right := pi*0.25
    for i := 0; i < 55; i++ {
        guess := (left+right)*0.5
        v := wave(guess)
        if v*v > h {
            right = guess
        } else {
            left = guess
        }
    }
    arc := left+right
    if far {
        arc = pi-arc
    }
    return display([]float64{arc*points[4]},1)
}`,
  rust: `${display.rust}

${waves.rust}

fn haversine(data: Vec<f64>) -> String {
    let pi = 3.141592653589793;
    let scale = pi/360.0;
    let mut delta = data[1]-data[3];
    if delta < 0.0 { delta = -delta; }
    if delta > 180.0 { delta = 360.0-delta; }
    let product = wave((90.0-data[0])*2.0*scale)*wave((90.0-data[2])*2.0*scale);
    let mut y = wave((data[0]-data[2])*scale);
    let mut x = wave(delta*scale);
    let mut h = y*y+x*x*product;
    let mut base = 0.0;
    let mut sign = 1.0;
    if h > 0.5 {
        base = pi;
        sign = -1.0;
        x = wave((180.0-delta)*scale);
        y = wave((data[0]+data[2])*scale);
        h = y*y+x*x*product;
    }
    let mut half = 0.0;
    let mut step = pi*0.25;
    for k in 0..55 {
        step *= 0.5;
        let test = wave(half+step);
        if test*test < h { half += step; }
    }
    return display(vec![data[4]*(base+sign*2.0*half)],1);
}`,
};
