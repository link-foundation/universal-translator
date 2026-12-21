// Display each block of n x n entries in row-major order.
// The same digit extraction handles ties and negative zero across platforms.
export const display = {
  javascript: `function display(data, n) {
  let text = "";
  for (let i = 0; i < data.length; i++) {
    if (i > 0) {
      if (i % n === 0) {
        text += "\\n";
      } else {
        text += " ";
      }
    }
    let rest = data[i] * 100000.0;
    if (rest <= -0.5) {
      text += "-";
      rest = -rest;
    }
    rest += 0.5;
    let place = 100000.0;
    while (rest >= place * 10.0) {
      place *= 10.0;
    }
    while (place >= 1.0) {
      let digit = 0;
      while (rest >= place) {
        digit++;
        rest -= place;
      }
      text = \`\${text}\${digit}\`;
      if (place === 100000.0) {
        text += ".";
      }
      place = place / 10.0;
    }
  }
  return text;
}`,
  python: `def display(entries, width):
    out = ""
    pos = 0
    for value in entries:
        if pos > 0:
            if pos % width == 0:
                out += "\\n"
            else:
                out += " "
        pos += 1
        x = value * 100000.0
        if x <= -0.5:
            x = -x
            out += "-"
        x += 0.5
        unit = 100000.0
        while 10.0 * unit <= x:
            unit *= 10.0
        while unit >= 1.0:
            count = 0
            while unit <= x:
                x -= unit
                count += 1
            out = f"{out}{count}"
            if unit == 100000.0:
                out += "."
            unit = unit / 10.0
    return out`,
  go: `func display(values []float64, size int) string {
    result := ""
    for k := 0; k < len(values); k++ {
        if k != 0 {
            if k % size == 0 {
                result += "\\n"
            } else {
                result += " "
            }
        }
        remaining := values[k] * 100000.0
        if remaining <= -0.5 {
            result += "-"
            remaining = -remaining
        }
        remaining += 0.5
        scale := 100000.0
        for scale * 10.0 <= remaining {
            scale *= 10.0
        }
        for scale >= 1.0 {
            d := 0
            for remaining >= scale {
                remaining -= scale
                d++
            }
            result = fmt.Sprintf("%v%v", result, d)
            if scale == 100000.0 {
                result += "."
            }
            scale = scale / 10.0
        }
    }
    return result
}`,
  rust: `fn display(numbers: Vec<f64>, columns: i64) -> String {
    let mut line = String::from("");
    let length = numbers.len() as i64;
    for offset in 0..length {
        if offset > 0 {
            if offset % columns == 0 {
                line += "\\n";
            } else {
                line += " ";
            }
        }
        let mut scaled = numbers[offset as usize] * 100000.0;
        if scaled <= -0.5 {
            line += "-";
            scaled = -scaled;
        }
        scaled += 0.5;
        let mut weight = 100000.0;
        while weight * 10.0 <= scaled {
            weight *= 10.0;
        }
        while weight >= 1.0 {
            let mut numeral = 0;
            while scaled >= weight {
                numeral += 1;
                scaled -= weight;
            }
            line = format!("{}{}", line, numeral);
            if weight == 100000.0 {
                line += ".";
            }
            weight = weight / 10.0;
        }
    }
    return line;
}`,
};

// Use a floating literal for the decimal scale in all four source dialects.
export function fixedDisplay(places) {
  const scale = `1${'0'.repeat(places)}.0`;
  return Object.fromEntries(
    Object.entries(display).map(([profile, source]) => [
      profile,
      source.replaceAll('100000.0', scale),
    ])
  );
}

export function rows(matrix) {
  return matrix.map((row) => row.map((x) => x.toFixed(5)).join(' ')).join('\n');
}

// Newton iteration for a strictly positive squared norm or pivot.
export const roots = {
  javascript: `function root(x) {
  let v = x + 1.0;
  let next = (v + x / v) / 2.0;
  while (next < v) {
    v = next;
    next = (v + x / v) / 2.0;
  }
  return v;
}`,
  python: `def square_root(x):
    y = 1.0 + x
    while y > x / y:
        step = 0.5 * (y + x / y)
        if step >= y:
            return y
        y = step
    return y`,
  go: `func sqrt(x float64) float64 {
    z := x + 1.0
    y := 0.5 * (z + x / z)
    for y < z {
        z = y
        y = 0.5 * (z + x / z)
    }
    return z
}`,
  rust: `fn positive_root(value: f64) -> f64 {
    let mut high = value + 1.0;
    let mut guess = (high + value / high) * 0.5;
    while guess < high {
        high = guess;
        guess = (high + value / high) * 0.5;
    }
    return high;
}`,
};
