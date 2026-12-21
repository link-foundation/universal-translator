import { display, roots } from './matrix-output.mjs';

// Center x, center y, radius. The first result comes from revision 417688.
// Other answers follow from disk areas and the lens of two unit disks.
const disks = [
  1.6417233788, 1.6121789534, 0.0848270516, -1.4944608174, 1.2077959613,
  1.1039549836, 0.6110294452, -0.6907087527, 0.9089162485, 0.3844862411,
  0.2923344616, 0.2375743054, -0.249589295, -0.3832854473, 1.0845181219,
  1.7813504266, 1.6178237031, 0.8162655711, -0.1985249206, -0.8343333301,
  0.0538864941, -1.7011985145, -0.1263820964, 0.4776976918, -0.4319462812,
  1.4104420482, 0.7886291537, 0.2178372997, -0.9499557344, 0.0357871187,
  -0.6294854565, -1.3078893852, 0.7653357688, 1.7952608455, 0.6281269104,
  0.2727652452, 1.4168575317, 1.0683357171, 1.1016025378, 1.4637371396,
  0.9463877418, 1.1846214562, -0.5263668798, 1.7315156631, 1.4428514068,
  -1.2197352481, 0.9144146579, 1.0727263474, -0.1389358881, 0.109280578,
  0.7350208828, 1.5293954595, 0.0030278255, 1.2472867347, -0.5258728625,
  1.3782633069, 1.3495508831, -0.1403562064, 0.2437382535, 1.3804956588,
  0.8055826339, -0.0482092025, 0.3327165165, -0.6311979224, 0.7184578971,
  0.2491045282, 1.4685857879, -0.8347049536, 1.3670667538, -0.6855727502,
  1.6465021616, 1.0593087096, 0.0152957411, 0.0638919221, 0.9771215985,
];
const six = (source) => source.replaceAll('100000.0', '1000000.0');

// Split both semicircles at every intersection. On each interval the
// midpoint decides whether the arc belongs to the boundary of the union.
// Integrate y dx along every exposed upper arc and subtract the lower ones.
// The primitive uses asin(x/r) = 2 atan(x / (r + sqrt(r² - x²))).
export const circleArea = {
  pageid: 8946,
  revision: 417688,
  name: 'area',
  realLists: true,
  inputs: [
    [disks],
    [[1, 2, 1]],
    [[0, 0, 1, 1, 0, 1]],
    [[0, 1, 2, 0, 1, 2, 1, 1, 1]],
    [[-1, 4, 1, 1, 4, 1, 5, 8, 2]],
    [[-2, -5, 1, -2, -4, 1]],
    [[0, 0, 0]],
    [[1, 2, 1, 1, 3, 2]],
    [[-1.5, 0, 1, 0, 0, 1, 1.5, 0, 1]],
  ],
  expected: [
    21.5650366,
    Math.PI,
    (4 * Math.PI) / 3 + Math.sqrt(3) / 2,
    4 * Math.PI,
    6 * Math.PI,
    (4 * Math.PI) / 3 + Math.sqrt(3) / 2,
    0,
    4 * Math.PI,
    3 * Math.PI - 4 * Math.acos(0.75) + 1.5 * Math.sqrt(1.75),
  ].map((x) => x.toFixed(6)),
  javascript: `${six(display.javascript)}

${roots.javascript}

function primitive(x, radius) {
  const square = radius * radius;
  let height = 0.0;
  if (square > x * x) {
    height = root(square - x * x);
  }
  let t = x / (radius + height);
  for (let k = 0; k < 2; k++) {
    t = t / (1.0 + root(1.0 + t * t));
  }
  let term = t;
  let divisor = 1.0;
  let sum = 0.0;
  for (let m = 0; m < 12; m++) {
    sum += term / divisor;
    term *= -t * t;
    divisor += 2.0;
  }
  return 0.5 * x * height + 4.0 * square * sum;
}

function area(data) {
  const cuts = new Array(data.length + 2).fill(0.0);
  let total = 0.0;
  let i = 0;
  while (i < data.length) {
    const cx = data[i];
    const cy = data[i+1];
    const r = data[i+2];
    let hidden = 0;
    let count = 2;
    cuts[0] = -r;
    cuts[1] = r;
    let j = 0;
    while (j < data.length) {
      const dx = data[j] - cx;
      const dy = data[j+1] - cy;
      const other = data[j+2];
      const d2 = dx*dx + dy*dy;
      const gap = other - r;
      const width = r + other;
      if (d2 <= gap*gap && (gap > 0.0 || (gap === 0.0 && j < i))) {
        hidden = 1;
      }
      if (d2 > gap*gap && d2 < width*width) {
        const d = root(d2);
        const a = (r*r - other*other + d2) / (2.0*d);
        if (r*r > a*a) {
          const h = root(r*r - a*a);
          cuts[count] = (dx*a - dy*h) / d;
          cuts[count+1] = (dx*a + dy*h) / d;
          count += 2;
        }
      }
      j += 3;
    }
    if (hidden === 0 && r > 0.0) {
      for (let b = 1; b < count; b++) {
        const key = cuts[b];
        let k = b;
        while (k > 0 && cuts[k-1] > key) {
          cuts[k] = cuts[k-1];
          k--;
        }
        cuts[k] = key;
      }
      for (let n = 1; n < count; n++) {
        const lo = cuts[n-1];
        const hi = cuts[n];
        const mid = (lo + hi) / 2.0;
        if (lo < hi && mid*mid < r*r) {
          const y = root(r*r - mid*mid);
          let top = 1;
          let bottom = 1;
          let s = 0;
          while (s < data.length) {
            const px = cx - data[s];
            const py = cy - data[s+1];
            const size = data[s+2];
            if (px !== 0.0 || py !== 0.0 || size !== r) {
              const x = px + mid;
              if (x*x + (py+y)*(py+y) < size*size) {
                top = 0;
              }
              if (x*x + (py-y)*(py-y) < size*size) {
                bottom = 0;
              }
            }
            s += 3;
          }
          const cap = primitive(hi,r) - primitive(lo,r);
          if (top === 1) {
            total += cap + cy*(hi-lo);
          }
          if (bottom === 1) {
            total += cap - cy*(hi-lo);
          }
        }
      }
    }
    i += 3;
  }
  return display([total],1);
}`,
  python: `${six(display.python)}

${roots.python}

def arc(x, r):
    square = r*r
    h = 0.0
    if x*x < square:
        h = square_root(square - x*x)
    ratio = x / (r + h)
    for step in range(2):
        ratio = ratio / (1.0 + square_root(1.0 + ratio*ratio))
    angle = 0.0
    denominator = 23.0
    for term in range(12):
        angle = 1.0 / denominator - ratio*ratio*angle
        denominator -= 2.0
    return 0.5*h*x + 4.0*ratio*angle*square

def area(discs):
    result = 0.0
    i = 0
    while i < len(discs):
        x = discs[i]
        y = discs[i+1]
        radius = discs[i+2]
        cuts = [0.0] * (len(discs) + 2)
        cuts[0] = -radius
        cuts[1] = radius
        count = 2
        covered = 0
        j = 0
        while j < len(discs):
            u = discs[j]-x
            v = discs[j+1]-y
            r = discs[j+2]
            distance = u*u + v*v
            diff = r-radius
            combined = r+radius
            if distance <= diff*diff:
                if r > radius or (r == radius and j < i):
                    covered = 1
            else:
                if distance < combined*combined:
                    scale = (distance - diff*combined) / (2.0*distance)
                    offset = radius*radius / distance - scale*scale
                    if offset > 0.0:
                        spread = v * square_root(offset)
                        cuts[count] = scale*u + spread
                        cuts[count+1] = scale*u - spread
                        count += 2
            j += 3
        if covered == 0 and radius > 0.0:
            for a in range(count):
                for b in range(a+1, count):
                    if cuts[a] > cuts[b]:
                        swap = cuts[a]
                        cuts[a] = cuts[b]
                        cuts[b] = swap
            for k in range(1, count):
                left = cuts[k-1]
                right = cuts[k]
                m = 0.5*(left+right)
                if right > left and radius*radius > m*m:
                    height = square_root(radius*radius - m*m)
                    cap = arc(right,radius) - arc(left,radius)
                    direction = 1.0
                    for side in range(2):
                        visible = 1
                        pos = 0
                        while pos < len(discs):
                            dx = x - discs[pos]
                            dy = y - discs[pos+1]
                            other = discs[pos+2]
                            if dx != 0.0 or dy != 0.0 or radius != other:
                                p = dx+m
                                q = dy+direction*height
                                if p*p + q*q < other*other:
                                    visible = 0
                            pos += 3
                        if visible == 1:
                            result += cap + direction*y*(right-left)
                        direction = -direction
        i += 3
    return display([result],1)`,
  go: `${six(display.go)}

${roots.go}

func integral(u float64, r float64) float64 {
    z := 0.0
    if r*r > u*u {
        z = sqrt(r*r - u*u)
    }
    t := u / (r + z)
    for i := 0; i < 2; i++ {
        t = t / (sqrt(1.0+t*t)+1.0)
    }
    angle := t
    term := t
    odd := 3.0
    for k := 1; k < 12; k++ {
        term = -term*t*t
        angle += term / odd
        odd += 2.0
    }
    return u*z*0.5 + 4.0*r*r*angle
}

func area(circles []float64) string {
    value := 0.0
    bounds := make([]float64, len(circles)+2)
    index := 0
    for index < len(circles) {
        x := circles[index]
        y := circles[index+1]
        r := circles[index+2]
        bounds[0] = -r
        bounds[1] = r
        used := 2
        active := 1
        other := 0
        for other < len(circles) {
            dx := circles[other]-x
            dy := circles[other+1]-y
            s := circles[other+2]
            norm := dx*dx + dy*dy
            sum := r+s
            gap := r-s
            if norm <= gap*gap && (s > r || (s == r && other < index)) {
                active = 0
            }
            if norm < sum*sum && norm > gap*gap {
                length := sqrt(norm)
                along := (norm + gap*sum) / (2.0*length)
                if along*along < r*r {
                    across := sqrt(r*r - along*along)
                    bounds[used] = (along*dx + across*dy) / length
                    bounds[used+1] = (along*dx - across*dy) / length
                    used += 2
                }
            }
            other += 3
        }
        if active == 1 && r > 0.0 {
            for pass := 0; pass < used; pass++ {
                for b := 1; b < used-pass; b++ {
                    if bounds[b-1] > bounds[b] {
                        old := bounds[b]
                        bounds[b] = bounds[b-1]
                        bounds[b-1] = old
                    }
                }
            }
            for a := 1; a < used; a++ {
                low := bounds[a-1]
                high := bounds[a]
                mid := (low+high)*0.5
                if high > low && r*r > mid*mid {
                    h := sqrt(r*r-mid*mid)
                    upper := 1
                    lower := 1
                    j := 0
                    for j < len(circles) {
                        ax := x-circles[j]
                        ay := y-circles[j+1]
                        rad := circles[j+2]
                        if ax != 0.0 || ay != 0.0 || rad != r {
                            limit := rad*rad - (ax+mid)*(ax+mid)
                            if (ay+h)*(ay+h) < limit {
                                upper = 0
                            }
                            if (ay-h)*(ay-h) < limit {
                                lower = 0
                            }
                        }
                        j += 3
                    }
                    slice := integral(high,r) - integral(low,r)
                    shift := y*(high-low)
                    if upper == 1 {
                        value += slice+shift
                    }
                    if lower == 1 {
                        value += slice-shift
                    }
                }
            }
        }
        index += 3
    }
    return display([]float64{value},1)
}`,
  rust: `${six(display.rust)}

${roots.rust}

fn segment(x: f64, radius: f64) -> f64 {
    let square = radius*radius;
    let mut y = 0.0;
    if x*x < square {
        y = positive_root(square - x*x);
    }
    let mut u = x / (radius + y);
    for _step in 0..2 {
        u = u / (1.0 + positive_root(1.0 + u*u));
    }
    let mut series = 0.0;
    let mut order = 23.0;
    for _k in 0..12 {
        series = u / order - u*u*series;
        order -= 2.0;
    }
    return x*y*0.5 + 4.0*square*series;
}

fn area(data: Vec<f64>) -> String {
    let length = data.len() as i64;
    let mut points = vec![0.0; (length+2) as usize];
    let mut total = 0.0;
    let mut i = 0;
    while i < length {
        let x = data[i as usize];
        let y = data[(i+1) as usize];
        let r = data[(i+2) as usize];
        points[0] = -r;
        points[1] = r;
        let mut size = 2;
        let mut inside = 0;
        let mut j = 0;
        while j < length {
            let vx = data[j as usize]-x;
            let vy = data[(j+1) as usize]-y;
            let s = data[(j+2) as usize];
            let d = vx*vx + vy*vy;
            if d <= (s-r)*(s-r) {
                if r < s || (r == s && j < i) {
                    inside = 1;
                }
            } else {
                if d < (r+s)*(r+s) {
                    let distance = positive_root(d);
                    let axis = 0.5 * (d+r*r-s*s) / distance;
                    let square = r*r - axis*axis;
                    if square > 0.0 {
                        let shift = vy*positive_root(square) / distance;
                        let center = vx*axis / distance;
                        points[size as usize] = center - shift;
                        points[(size+1) as usize] = center + shift;
                        size += 2;
                    }
                }
            }
            j += 3;
        }
        if inside == 0 && r > 0.0 {
            for right in 1..size {
                let current = points[right as usize];
                let mut p = right;
                while p > 0 && current < points[(p-1) as usize] {
                    points[p as usize] = points[(p-1) as usize];
                    p -= 1;
                }
                points[p as usize] = current;
            }
            for pos in 1..size {
                let a = points[(pos-1) as usize];
                let b = points[pos as usize];
                let sample = 0.5*(a+b);
                if b > a && sample*sample < r*r {
                    let height = positive_root(r*r - sample*sample);
                    let delta = segment(b,r) - segment(a,r);
                    let mut sign = -1.0;
                    for _side in 0..2 {
                        let mut free = 1;
                        let mut k = 0;
                        while k < length {
                            let dx = x-data[k as usize];
                            let dy = y-data[(k+1) as usize];
                            let other = data[(k+2) as usize];
                            if dx != 0.0 || dy != 0.0 || other != r {
                                let u = dx+sample;
                                let v = dy+sign*height;
                                if u*u + v*v < other*other {
                                    free = 0;
                                }
                            }
                            k += 3;
                        }
                        if free == 1 {
                            total += delta + sign*y*(b-a);
                        }
                        sign = -sign;
                    }
                }
            }
        }
        i += 3;
    }
    return display(vec![total],1);
}`,
};
