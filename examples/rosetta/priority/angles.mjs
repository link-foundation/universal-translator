import { display } from './matrix-output.mjs';

// Each input is read once in each scale. Keep the unnormalized value
// in column one and put the normalized diagonal in the conversion table.
// Eight decimals distinguish the sixth sample from a whole turn.
const values = [
  -2,
  -1,
  0,
  1,
  2,
  6.2831853,
  16,
  57.2957795,
  359,
  399,
  6399,
  1000000,
  -45,
  -360,
  400,
  -6400,
  2 * Math.PI,
  -2 * Math.PI,
];
const turn = [360, 400, 6400, 2 * Math.PI];
const precise = (code) => code.replaceAll('100000.0', '100000000.0');
function table(x) {
  return turn
    .map((period) =>
      [x, ...turn.map((scale) => ((x % period) / period) * scale)]
        .map((a) => a.toFixed(8))
        .join(' ')
    )
    .join('\n');
}

export const angles = {
  pageid: 12451,
  revision: 419275,
  name: 'angles',
  realLists: true,
  inputs: values.map((angle) => [[angle]]),
  expected: values.map(table),
  javascript: `${precise(display.javascript)}

function normalized(angle, period) {
    let magnitude = angle;
    if (angle < 0.0) magnitude = -angle;
    while (magnitude >= period) {
        let span = period;
        while (span*2.0 <= magnitude) span *= 2.0;
        magnitude -= span;
    }
    if (angle < 0.0) return -magnitude;
    return magnitude;
}

function angles(data) {
    const turns = [360.0,400.0,6400.0,6.283185307179586];
    const out = new Array(20).fill(0.0);
    for (let i = 0; i < 4; i++) {
        out[i*5] = data[0];
        const fraction = normalized(data[0],turns[i])/turns[i];
        for (let j = 0; j < 4; j++) {
            out[i*5+j+1] = fraction*turns[j];
        }
    }
    return display(out,5);
}`,
  python: `${precise(display.python)}

def fraction(angle, full):
    if angle < 0.0:
        return -fraction(-angle, full)
    step = full
    while step <= angle:
        step *= 2.0
    while step > full:
        step = step / 2.0
        if angle >= step:
            angle -= step
    return angle/full

def angles(values):
    units = [360.0,400.0,6400.0,6.283185307179586]
    result = [0.0]*20
    index = 0
    for source in units:
        result[index] = values[0]
        part = fraction(values[0],source)
        for target in units:
            index += 1
            result[index] = target*part
        index += 1
    return display(result,5)`,
  go: `${precise(display.go)}

func reduce(x float64, limit float64) float64 {
    sign := 1.0
    if x < 0.0 {
        sign = -1.0
        x = -x
    }
    span := limit
    for span*2.0 <= x {
        span *= 2.0
    }
    for span >= limit {
        if span <= x {
            x -= span
        }
        span = span*0.5
    }
    return sign*x
}

func angles(arg []float64) string {
    circle := []float64{360.0,400.0,6400.0,6.283185307179586}
    answer := make([]float64,20)
    for row := 0; row < 4; row++ {
        offset := 5*row
        answer[offset] = arg[0]
        value := reduce(arg[0],circle[row])
        for col := 0; col < 4; col++ {
            answer[offset+col+1] = value*circle[col]/circle[row]
        }
    }
    return display(answer,5)
}`,
  rust: `${precise(display.rust)}

fn turns(value: f64, unit: f64) -> f64 {
    let mut x = value;
    let mut direction = 1.0;
    if x < 0.0 {
        direction = -1.0;
        x = -x;
    }
    let mut span = unit;
    while span < x {
        span *= 2.0;
    }
    while span >= unit {
        if x >= span {
            x -= span;
        }
        span *= 0.5;
    }
    return direction*x/unit;
}

fn angles(input: Vec<f64>) -> String {
    let scales = vec![360.0,400.0,6400.0,6.283185307179586];
    let mut output = vec![0.0;20];
    for i in 0..4 {
        let offset = i*5;
        output[offset as usize] = input[0];
        let part = turns(input[0],scales[i as usize]);
        for j in 0..4 {
            output[(offset+1+j) as usize] = scales[j as usize]*part;
        }
    }
    return display(output,5);
}`,
};
