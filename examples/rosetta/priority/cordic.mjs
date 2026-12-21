import { display, roots } from './matrix-output.mjs';

// Each step rotates by atan(10^-k). Stop below 10^-14, so the
// last table entry always fits. Normalize the vector only once.
const rotations = Array.from({ length: 15 }, (_, k) => Math.atan(10 ** -k));
const radians = [
  -9,
  0,
  1.5,
  6,
  -Math.PI / 2,
  Math.PI,
  (3 * Math.PI) / 2,
  0.125,
  -0.75,
];
const precise = (code) => code.replaceAll('100000.0', '10000000000.0');
export const cordic = {
  pageid: 18874,
  revision: 420793,
  name: 'cosine',
  realLists: true,
  inputs: radians.map((angle) => [[angle], rotations]),
  expected: radians.map((angle) =>
    Math.abs(Math.cos(angle)) < 5e-11
      ? '0.0000000000'
      : Math.cos(angle).toFixed(10)
  ),
  javascript: `${precise(display.javascript)}

${roots.javascript}

function cosine(input, turns) {
  const pi = 3.141592653589793;
  let a = input[0];
  if (a < 0.0) a = -a;
  while (a > pi) {
    a -= 2.0*pi;
  }
  if (a < 0.0) a = -a;
  let sign = 1.0;
  if (a > pi/2.0) {
    a = pi-a;
    sign = -1.0;
  }
  let x = 1.0;
  let y = 0.0;
  let step = 1.0;
  let k = 0;
  while (a > 0.00000000000001) {
    while (turns[k] > a) {
      k++;
      step *= 0.1;
    }
    const next = x-y*step;
    y += x*step;
    x = next;
    a -= turns[k];
  }
  return display([sign*x/root(x*x+y*y)], 1);
}`,
  python: `${precise(display.python)}

${roots.python}

def cosine(values, angles):
    half = 1.5707963267948966
    alpha = values[0]
    while alpha < -2.0*half:
        alpha += 4.0*half
    while alpha > 2.0*half:
        alpha -= 4.0*half
    if alpha < 0.0:
        alpha = -alpha
    direction = 1.0
    if alpha > half:
        alpha = 2.0*half - alpha
        direction = -1.0
    scale = 1.0
    x = 1.0
    y = 0.0
    for theta in angles:
        while alpha > 0.00000000000001 and theta <= alpha:
            old = x
            x -= scale*y
            y += scale*old
            alpha -= theta
        scale = scale / 10.0
    c = x / square_root(x*x+y*y)
    return display([direction*c], 1)`,
  go: `${precise(display.go)}

${roots.go}

func cosine(values []float64, angles []float64) string {
    angle := values[0]
    pi := 3.141592653589793
    for angle < 0.0 { angle += 2.0*pi }
    for angle > 2.0*pi { angle -= 2.0*pi }
    if angle > pi { angle = 2.0*pi-angle }
    polarity := 1.0
    if angle > 0.5*pi {
        angle = pi-angle
        polarity = -1.0
    }
    horiz := 1.0
    vert := 0.0
    gain := 1.0
    for j := 0; j < len(angles); j++ {
        for angle >= angles[j] && angle > 0.00000000000001 {
            delta := gain*horiz
            horiz -= gain*vert
            vert += delta
            angle -= angles[j]
        }
        gain *= 0.1
    }
    v := polarity*horiz/sqrt(horiz*horiz+vert*vert)
    return display([]float64{v}, 1)
}`,
  rust: `${precise(display.rust)}

${roots.rust}

fn cosine(input: Vec<f64>, table: Vec<f64>) -> String {
    let pi = 3.141592653589793;
    let mut remaining = input[0];
    if remaining < 0.0 { remaining = -remaining; }
    let mut sign = 1.0;
    while remaining > pi {
        remaining -= pi;
        sign = -sign;
    }
    if remaining > pi*0.5 {
        remaining = pi-remaining;
        sign = -sign;
    }
    let mut x = 1.0;
    let mut y = 0.0;
    let mut weight = 1.0;
    let mut index = 0;
    while remaining > 0.00000000000001 {
        if table[index as usize] > remaining {
            index += 1;
            weight = weight / 10.0;
        } else {
            remaining -= table[index as usize];
            let dy = x*weight;
            x -= y*weight;
            y += dy;
        }
    }
    let ratio = x / positive_root(x*x + y*y);
    return display(vec![sign*ratio], 1);
}`,
};
