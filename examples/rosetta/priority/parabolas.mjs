import { display } from './matrix-output.mjs';

// With u = y - 2, the parabolas satisfy x = 5u² - 3 and u = 3 - 5x².
// Hence (x + u)(1 - 5(u - x)) = 0. Solve the two quadratics in x
// independently of either numerical method, in ascending parameter order.
const points = [
  [(1 + Math.sqrt(61)) / 10, -1],
  [(-1 - Math.sqrt(57)) / 10, 1],
  [(1 - Math.sqrt(61)) / 10, -1],
  [(-1 + Math.sqrt(57)) / 10, 1],
].map(([x, sign]) =>
  [x, sign === -1 ? 2 - x : 2.2 + x].map((v) => v.toFixed(9)).join(' ')
);
const precise = (code) => code.replaceAll('100000.0', '1000000000.0');
const curve = {
  javascript: `${precise(display.javascript)}

function curve(a, b, c, t) {
    const s = 1.0-t;
    const left = a*s+b*t;
    const right = b*s+c*t;
    return s*left+t*right;
}
function residual(t) {
    const x = curve(2.0, -8.0, 2.0, t);
    const y = curve(1.0, 2.0, 3.0, t);
    return 5.0*x*x+y-5.0;
}
function point(t) {
    return display([curve(2.0, -8.0, 2.0, t), curve(1.0, 2.0, 3.0, t)], 2);
}`,
  python: `${precise(display.python)}

def interpolate(x, y, t):
    return (1.0-t)*x + t*y

def bezier(a, b, c, t):
    return interpolate(interpolate(a,b,t), interpolate(b,c,t), t)

def error_at(t):
    x = bezier(2.0,-8.0,2.0,t)
    return 5.0*x*x + bezier(1.0,2.0,3.0,t) - 5.0

def point(t):
    x = bezier(2.0,-8.0,2.0,t)
    y = bezier(1.0,2.0,3.0,t)
    return display([x,y], 2)`,
  go: `${precise(display.go)}

func bezier(t float64, a float64, b float64, c float64) float64 {
    v := 1.0-t
    return (a*v+b*t)*v + (b*v+c*t)*t
}

func residual(t float64) float64 {
    x := bezier(t, 2.0, -8.0, 2.0)
    return x*x*5.0 + bezier(t, 1.0, 2.0, 3.0) - 5.0
}

func point(t float64) string {
    return display([]float64{bezier(t, 2.0, -8.0, 2.0), bezier(t, 1.0, 2.0, 3.0)}, 2)
}`,
  rust: `${precise(display.rust)}

fn casteljau(a: f64, b: f64, c: f64, t: f64) -> f64 {
    let v = 1.0-t;
    let first = v*a+t*b;
    let second = v*b+t*c;
    return v*first+t*second;
}

fn distance_at(t: f64) -> f64 {
    let horizontal = casteljau(2.0, -8.0, 2.0, t);
    let vertical = casteljau(1.0, 2.0, 3.0, t);
    return 5.0*horizontal*horizontal + vertical - 5.0;
}

fn point(t: f64) -> String {
    let values = vec![casteljau(2.0, -8.0, 2.0, t), casteljau(1.0, 2.0, 3.0, t)];
    return display(values, 2);
}`,
};

export const intersections = {
  pageid: 18733,
  revision: 418222,
  name: 'intersections',
  realLists: true,
  inputs: [[[0, 1]], [[0, 0.5]], [[0.5, 1]], [[0.4, 0.6]]],
  expected: [
    points.join('\n'),
    points.slice(0, 2).join('\n'),
    points.slice(2).join('\n'),
    'none',
  ],
  javascript: `${curve.javascript}

function intersections(bounds) {
    let text = "";
    let start = bounds[0];
    const step = (bounds[1]-start)/32.0;
    for (let i = 0; i < 32; i++) {
        const end = start+step;
        const sign = residual(start);
        if (sign*residual(end) < 0.0) {
            let lo = start;
            let hi = end;
            for (let k = 0; k < 48; k++) {
                const mid = (lo+hi)*0.5;
                if (sign*residual(mid) < 0.0) hi = mid;
                else lo = mid;
            }
            if (text !== "") text += "\\n";
            text += point(lo);
        }
        start = end;
    }
    if (text === "") return "none";
    return text;
}`,
  python: `${curve.python}

def intersections(interval):
    out = ""
    a = interval[0]
    width = (interval[1]-a)/64.0
    for i in range(64):
        b = a + width
        if error_at(a)*error_at(b) < 0.0:
            left = a
            right = b
            while right-left > 0.00000000000001:
                middle = (left+right)/2.0
                if error_at(middle)*error_at(right) > 0.0:
                    right = middle
                else:
                    left = middle
            if out != "":
                out += "\\n"
            out += point(right)
        a = b
    if out == "":
        return "none"
    return out`,
  go: `${curve.go}

func intersections(domain []float64) string {
    result := ""
    width := (domain[1]-domain[0])/32.0
    edge := domain[0]
    for j := 0; j < 32; j++ {
        a := edge
        edge += width
        b := edge
        if residual(a)*residual(b) < 0.0 {
            for b-a > 0.00000000000001 {
                t := a+(b-a)*0.5
                if residual(a)*residual(t) > 0.0 { a = t } else { b = t }
            }
            if result != "" { result += "\\n" }
            result += point((a+b)/2.0)
        }
    }
    if result == "" { return "none" }
    return result
}`,
  rust: `${curve.rust}

fn intersections(span: Vec<f64>) -> String {
    let mut output = String::from("");
    let stride = (span[1]-span[0])/64.0;
    let mut pos = span[0];
    for _i in 0..64 {
        let mut low = pos;
        pos += stride;
        let mut high = pos;
        let value = distance_at(high);
        if distance_at(low)*value < 0.0 {
            for _j in 0..45 {
                let half = 0.5*(low+high);
                if distance_at(half)*value < 0.0 { low = half; } else { high = half; }
            }
            if output != "" { output += "\\n"; }
            output += &point(low);
        }
    }
    if output == "" { return String::from("none"); }
    return output;
}`,
};

export const steffensen = {
  pageid: 18723,
  revision: 414739,
  name: 'solve',
  realLists: true,
  inputs: [
    ...Array.from({ length: 11 }, (_, i) => [[i / 10, 0.00000001], 1000]),
    [[0.5, 0.000001], 1000],
    [[0.1, 0.00000001], 1],
  ],
  expected: [
    ...Array.from({ length: 11 }, (_, i) =>
      i === 1 ? points[0] : i === 9 ? points[2] : 'no answer'
    ),
    'spurious answer',
    'no answer',
  ],
  javascript: `${curve.javascript}

function solve(settings, limit) {
    let t = settings[0];
    for (let i = 0; i < limit; i++) {
        const a = t + residual(t);
        const b = a + residual(a);
        const d = b-2.0*a+t;
        if (d === 0.0) {
            if (a === t) return point(t);
            return "no answer";
        }
        const next = t - (a-t)*(a-t)/d;
        if (next-t <= settings[1] && t-next <= settings[1]) {
            const error = residual(next);
            if (error < -0.00000001 || error > 0.00000001) return "spurious answer";
            return point(next);
        }
        t = next;
    }
    return "no answer";
}`,
  python: `${curve.python}

def advance(t):
    return t + error_at(t)

def solve(initial, iterations):
    current = initial[0]
    epsilon = initial[1]
    for step in range(iterations):
        first = advance(current)
        second = advance(first)
        denominator = second-2.0*first+current
        if first == current:
            return point(current)
        if denominator == 0.0:
            return "no answer"
        shift = (first-current)*(first-current)/denominator
        current -= shift
        if shift >= -epsilon and shift <= epsilon:
            test = error_at(current)
            if test >= -0.00000001 and test <= 0.00000001:
                return point(current)
            return "spurious answer"
    return "no answer"`,
  go: `${curve.go}

func solve(args []float64, maximum int) string {
    p := args[0]
    for count := 0; count < maximum; count++ {
        value := residual(p)
        if value == 0.0 { return point(p) }
        diff := residual(p+value)-value
        if diff == 0.0 { return "no answer" }
        delta := value*value/diff
        p -= delta
        if delta*delta <= args[1]*args[1] {
            r := residual(p)
            if r*r > 0.0000000000000001 { return "spurious answer" }
            return point(p)
        }
    }
    return "no answer"
}`,
  rust: `${curve.rust}

fn solve(start: Vec<f64>, maximum: i64) -> String {
    let mut t = start[0];
    for _attempt in 0..maximum {
        let y = t + distance_at(t);
        if y == t { return point(t); }
        let z = y + distance_at(y);
        let divisor = z-2.0*y+t;
        if divisor == 0.0 { return String::from("no answer"); }
        let change = (y-t)*(y-t)/divisor;
        t -= change;
        if change <= start[1] && change >= -start[1] {
            let check = distance_at(t);
            if check > 0.00000001 || check < -0.00000001 {
                return String::from("spurious answer");
            }
            return point(t);
        }
    }
    return String::from("no answer");
}`,
};
