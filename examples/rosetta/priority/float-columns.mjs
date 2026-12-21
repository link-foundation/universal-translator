// Expected bytes are independent of each formatter. The second sample crosses
// the two exponent thresholds and rounds up into a new decade.
const written = {
  filename: '1\t1\n2\t1.4142\n3\t1.7321\n1e+011\t3.1623e+005\n',
  edges: '0\t-1.25\n1e+003\t0.0001\n-12.3\t1.23e-005\n0.01\t1000\n',
};

export const floatColumns = {
  pageid: 800,
  revision: 417741,
  runs: [{}, { filename: 'obsolete data\n', edges: 'replace\n' }].map(
    (files) => ({
      files,
      written,
      stdout: '',
    })
  ),
  source: `import { writeFile } from './common-library.mjs';

function significant(value, precision) {
  if (value === 0.0) {
    return "0";
  }
  let text = "";
  let rest = value;
  if (rest < 0.0) {
    text = "-";
    rest = -rest;
  }
  let exponent = 0;
  while (rest >= 10.0) {
    rest = rest / 10.0;
    exponent++;
  }
  while (rest < 1.0) {
    rest *= 10.0;
    exponent--;
  }
  let half = 0.5;
  for (let i = 1; i < precision; i++) {
    half = half / 10.0;
  }
  rest += half;
  if (rest >= 10.0) {
    rest = rest / 10.0;
    exponent++;
  }
  let point = exponent + 1;
  let suffix = "";
  if (exponent < -4 || exponent >= precision) {
    point = 1;
    let magnitude = exponent;
    suffix = "e+";
    if (exponent < 0) {
      suffix = "e-";
      magnitude = -exponent;
    }
    if (magnitude < 100) {
      suffix += "0";
    }
    if (magnitude < 10) {
      suffix += "0";
    }
    suffix = \`\${suffix}\${magnitude}\`;
  }
  if (point <= 0) {
    text += "0.";
    while (point < 0) {
      text += "0";
      point++;
    }
    point = -1;
  }
  let pending = "";
  for (let k = 0; k < precision; k++) {
    if (k === point) {
      pending = ".";
    }
    let digit = 0;
    while (rest >= 1.0) {
      rest -= 1.0;
      digit++;
    }
    if (k >= point && digit === 0) {
      pending += "0";
    } else {
      text = \`\${text}\${pending}\${digit}\`;
      pending = "";
    }
    rest *= 10.0;
  }
  return text + suffix;
}

function columns(x, y, xprecision, yprecision) {
  let rows = "";
  for (let index = 0; index < x.length; index++) {
    rows += significant(x[index], xprecision) + "\\t" + significant(y[index], yprecision) + "\\n";
  }
  return rows;
}

writeFile("filename", columns([1.0, 2.0, 3.0, 100000000000.0], [1.0, 1.4142135623730951, 1.7320508075688772, 316227.76601683791], 3, 5));
writeFile("edges", columns([0.0, 999.9, -12.345, 0.01], [-1.25, 0.0001, 0.0000123, 1000.0], 3, 4));
`,
  sources: {
    python: `from common_library import write_file

def field(number, digits):
    if number == 0.0:
        return "0"
    out = ""
    mantissa = number
    if number < 0.0:
        out = "-"
        mantissa = -number
    power = 0
    while mantissa < 1.0:
        mantissa *= 10.0
        power -= 1
    while mantissa >= 10.0:
        mantissa = mantissa / 10.0
        power += 1
    rounding = 0.5
    for place in range(1, digits):
        rounding = rounding / 10.0
    mantissa += rounding
    if mantissa >= 10.0:
        power += 1
        mantissa = mantissa / 10.0
    order = power
    if power >= digits or power < -4:
        order = 0
    if order < 0:
        out += "0."
        zeros = -order - 1
        while zeros > 0:
            out += "0"
            zeros -= 1
    extra = ""
    for index in range(digits):
        if index == order + 1 and order >= 0:
            extra = "."
        part = 0
        while mantissa >= 1.0:
            part += 1
            mantissa -= 1.0
        mantissa *= 10.0
        if index > order and part == 0:
            extra += "0"
        else:
            out = f"{out}{extra}{part}"
            extra = ""
    if order != power:
        size = power
        if power < 0:
            out += "e-"
            size = -power
        else:
            out += "e+"
        if size < 100:
            out += "0"
        if size < 10:
            out += "0"
        out = f"{out}{size}"
    return out

def table(left, right, px, py):
    output = ""
    for row in range(len(left)):
        a = field(left[row], px)
        b = field(right[row], py)
        output += f"{a}\\t{b}\\n"
    return output

write_file("filename", table([1.0, 2.0, 3.0, 100000000000.0], [1.0, 1.4142135623730951, 1.7320508075688772, 316227.76601683791], 3, 5))
write_file("edges", table([0.0, 999.9, -12.345, 0.01], [-1.25, 0.0001, 0.0000123, 1000.0], 3, 4))
`,
    go: `package main

import "fmt"

func decimal(input float64, limit int) string {
    if input == 0.0 {
        return "0"
    }
    result := ""
    x := input
    if x < 0.0 {
        result = "-"
        x = -x
    }
    power := 0
    for x >= 10.0 {
        x = x / 10.0
        power++
    }
    for x < 1.0 {
        power--
        x *= 10.0
    }
    delta := 0.5
    for j := 1; j < limit; j++ {
        delta = delta / 10.0
    }
    x += delta
    if x >= 10.0 {
        x = x / 10.0
        power++
    }
    integral := power + 1
    end := ""
    if power >= limit || power < -4 {
        integral = 1
        absolute := power
        end = "e+"
        if absolute < 0 {
            absolute = -power
            end = "e-"
        }
        if absolute < 100 {
            end += "0"
        }
        if absolute < 10 {
            end += "0"
        }
        end = fmt.Sprintf("%v%v", end, absolute)
    }
    if integral <= 0 {
        result += "0."
        for z := 0; z < -integral; z++ {
            result += "0"
        }
    }
    trailing := ""
    for k := 0; k < limit; k++ {
        numeral := 0
        for x >= 1.0 {
            x -= 1.0
            numeral++
        }
        x *= 10.0
        if k == integral && integral > 0 {
            trailing = "."
        }
        if numeral != 0 || k < integral {
            result = fmt.Sprintf("%v%v%v", result, trailing, numeral)
            trailing = ""
        } else {
            trailing += "0"
        }
    }
    return result + end
}

func pairs(first []float64, second []float64, a int, b int) string {
    lines := ""
    for i := 0; i < len(first); i++ {
        lines += decimal(first[i], a) + "\\t" + decimal(second[i], b) + "\\n"
    }
    return lines
}

func main() {
    utWriteFile("filename", pairs([]float64{1.0, 2.0, 3.0, 100000000000.0}, []float64{1.0, 1.4142135623730951, 1.7320508075688772, 316227.76601683791}, 3, 5))
    utWriteFile("edges", pairs([]float64{0.0, 999.9, -12.345, 0.01}, []float64{-1.25, 0.0001, 0.0000123, 1000.0}, 3, 4))
}
`,
    rust: `mod common_library;
use common_library::write_file;

fn render(value: f64, precision: i64) -> String {
    if value == 0.0 {
        return "0".to_string();
    }
    let mut buffer = String::new();
    let mut fraction = value;
    if value < 0.0 {
        buffer += "-";
        fraction = -value;
    }
    let mut scale = 0;
    while fraction < 1.0 {
        fraction *= 10.0;
        scale -= 1;
    }
    while fraction >= 10.0 {
        fraction = fraction / 10.0;
        scale += 1;
    }
    let mut step = 0.5;
    for _i in 1..precision {
        step = step / 10.0;
    }
    fraction += step;
    if fraction >= 10.0 {
        scale += 1;
        fraction = fraction / 10.0;
    }
    let mut position = scale;
    if scale < -4 || scale >= precision {
        position = 0;
    }
    if position < 0 {
        buffer += "0.";
        while position < -1 {
            position += 1;
            buffer += "0";
        }
    }
    let mut held = String::new();
    for _k in 0..precision {
        let mut digit = 0;
        while fraction >= 1.0 {
            fraction -= 1.0;
            digit += 1;
        }
        if digit == 0 && position < 0 {
            held += "0";
        } else {
            buffer = format!("{}{}{}", buffer, held, digit);
            held = String::new();
        }
        if position == 0 {
            held += ".";
        }
        position -= 1;
        fraction *= 10.0;
    }
    if scale < -4 || scale >= precision {
        if scale < 0 {
            buffer += "e-";
            scale = -scale;
        } else {
            buffer += "e+";
        }
        if scale < 100 {
            buffer += "0";
        }
        if scale < 10 {
            buffer += "0";
        }
        buffer = format!("{}{}", buffer, scale);
    }
    return buffer;
}

fn records(xs: Vec<f64>, ys: Vec<f64>, left: i64, right: i64) -> String {
    let mut file = String::new();
    let size = xs.len() as i64;
    for row in 0..size {
        let first = render(xs[row as usize], left);
        let second = render(ys[row as usize], right);
        file = format!("{}{}\\t{}\\n", file, first, second);
    }
    return file;
}

fn main() {
    write_file("filename", &records(vec![1.0, 2.0, 3.0, 100000000000.0], vec![1.0, 1.4142135623730951, 1.7320508075688772, 316227.76601683791], 3, 5));
    write_file("edges", &records(vec![0.0, 999.9, -12.345, 0.01], vec![-1.25, 0.0001, 0.0000123, 1000.0], 3, 4));
}
`,
  },
};
