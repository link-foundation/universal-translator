import { withText } from './strings.mjs';

// Scan complete non-nested blocks, with caller-selected delimiters.
const original =
  '  /**\n   * Some comments\n   * longer comments here that we can parse.\n   *\n   * Rahoo \n   */\n   function subroutine() {\n    a = /* inline comment */ b + c ;\n   }\n   /*/ <-- tricky comments */\n\n   /**\n    * Another comment.\n    */\n    function something() {\n    }';
const snippets = [
  [original, '/*', '*/'],
  ['x/*one*//*two*/y', '/*', '*/'],
  ['plain / and *', '/*', '*/'],
  ['a<!--first-->b<!--second-->c', '<!--', '-->'],
  ['a«猫»b', '«', '»'],
  ['before(*one\ntwo*)after', '(*', '*)'],
];
const comments = withText({
  pageid: 6124,
  revision: 418493,
  name: 'strip_blocks',
  inputs: snippets,
  expected: snippets.map(([source, open, close]) => {
    const [head, ...rest] = source.split(open);
    return (
      head + rest.map((t) => t.slice(t.indexOf(close) + close.length)).join('')
    );
  }),
  javascript: `function strip_blocks(text, begin, end) {
  const size = ut_scalar_length(text);
  let i = 0;
  let out = "";
  while (i < size) {
    if (ut_scalar_slice(text, i, i + ut_scalar_length(begin)) === begin) {
      i += ut_scalar_length(begin);
      while (i < size && ut_scalar_slice(text, i, i + ut_scalar_length(end)) !== end) {
        i++;
      }
      i += ut_scalar_length(end);
    } else {
      out += ut_scalar_at(text, i);
      i++;
    }
  }
  return out;
}`,
  python: `def strip_blocks(text, begin, end):
    size = ut_scalar_length(text)
    i = 0
    out = ""
    while i < size:
        if ut_scalar_slice(text, i, i + ut_scalar_length(begin)) == begin:
            i += ut_scalar_length(begin)
            while i < size and ut_scalar_slice(text, i, i + ut_scalar_length(end)) != end:
                i += 1
            i += ut_scalar_length(end)
        else:
            out += ut_scalar_at(text, i)
            i += 1
    return out`,
  go: `func strip_blocks(text string, begin string, end string) string {
  size := ut_scalar_length(text)
  i := 0
  out := ""
  for i < size {
    if ut_scalar_slice(text, i, i + ut_scalar_length(begin)) == begin {
      i += ut_scalar_length(begin)
      for i < size && ut_scalar_slice(text, i, i + ut_scalar_length(end)) != end {
        i++
      }
      i += ut_scalar_length(end)
    } else {
      out += ut_scalar_at(text, i)
      i++
    }
  }
  return out
}`,
  rust: `fn strip_blocks(text: &str, begin: &str, end: &str) -> String {
  let size = ut_scalar_length(text);
  let mut i = 0;
  let mut out = String::new();
  while i < size {
    if ut_scalar_slice(text, i, i + ut_scalar_length(begin)) == begin {
      i += ut_scalar_length(begin);
      while i < size && ut_scalar_slice(text, i, i + ut_scalar_length(end)) != end {
        i += 1;
      }
      i += ut_scalar_length(end);
    } else {
      out.push_str(&ut_scalar_at(text, i));
      i += 1;
    }
  }
  return out;
}`,
});

// Exact signed decimals. The common power of ten and scaled values must fit
// integer arithmetic, including multiplication by the eight spark levels.
const series = [
  '1 2 3 4 5 6 7 8 7 6 5 4 3 2 1',
  '1.5, 0.5 3.5, 2.5 5.5, 4.5 7.5, 6.5',
  '0, 1, 19, 20',
  '0, 999, 4000, 4999, 7000, 7999',
  '-2.25,, -1\t0.5, 1.125',
  '5,5,5',
  '42',
  '',
];
const spark = withText({
  pageid: 9625,
  revision: 420568,
  name: 'sparkline',
  inputs: series.map((t) => [t]),
  expected: series.map((t) => {
    if (!t) {
      return '';
    }
    const data = t
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const low = Math.min(...data);
    const span = Math.max(...data) - low;
    return data
      .map(
        (v) =>
          '▁▂▃▄▅▆▇█'[
            span === 0 ? 0 : Math.min(7, Math.floor((8 * (v - low)) / span))
          ]
      )
      .join('');
  }),
  javascript: `function sparkline(text) {
  const line = text + " ";
  const size = ut_scalar_length(line);
  const values = new Array(size).fill(0);
  const scales = new Array(size).fill(0);
  let count = 0;
  let largest = 1;
  let sign = 1;
  let scale = 0;
  let digits = 0;
  let value = 0;
  for (let i = 0; i < size; i++) {
    const c = ut_scalar_at(line, i);
    let d = 0;
    while (d < 10 && ut_scalar_at("0123456789", d) !== c) {
      d++;
    }
    if (d < 10) {
      value = value * 10 + d;
      digits++;
      if (scale > 0) {
        scale *= 10;
      }
    } else if (c === ".") {
      scale = 1;
    } else if (c === "-") {
      sign = -1;
    } else if (digits > 0) {
      if (scale === 0) {
        scale = 1;
      }
      values[count] = sign * value;
      scales[count] = scale;
      if (scale > largest) {
        largest = scale;
      }
      count++;
      sign = 1;
      scale = 0;
      digits = 0;
      value = 0;
    }
  }
  let low = 0;
  let high = 0;
  for (let j = 0; j < count; j++) {
    const x = values[j] * Math.floor(largest / scales[j]);
    values[j] = x;
    if (j === 0 || x < low) {
      low = x;
    }
    if (j === 0 || x > high) {
      high = x;
    }
  }
  let result = "";
  for (let k = 0; k < count; k++) {
    let level = 0;
    if (high > low) {
      level = Math.floor(8 * (values[k] - low) / (high - low));
      if (level > 7) {
        level = 7;
      }
    }
    result += ut_scalar_at("▁▂▃▄▅▆▇█", level);
  }
  return result;
}`,
  python: `def sparkline(text):
    line = text + " "
    size = ut_scalar_length(line)
    values = [0] * size
    scales = [0] * size
    count = 0
    largest = 1
    sign = 1
    scale = 0
    digits = 0
    value = 0
    for i in range(size):
        c = ut_scalar_at(line, i)
        d = 0
        while d < 10 and ut_scalar_at("0123456789", d) != c:
            d += 1
        if d < 10:
            value = value * 10 + d
            digits += 1
            if scale > 0:
                scale *= 10
        elif c == ".":
            scale = 1
        elif c == "-":
            sign = -1
        elif digits > 0:
            if scale == 0:
                scale = 1
            values[count] = sign * value
            scales[count] = scale
            if scale > largest:
                largest = scale
            count += 1
            sign = 1
            scale = 0
            digits = 0
            value = 0
    low = 0
    high = 0
    for j in range(count):
        x = values[j] * (largest // scales[j])
        values[j] = x
        if j == 0 or x < low:
            low = x
        if j == 0 or x > high:
            high = x
    result = ""
    for k in range(count):
        level = 0
        if high > low:
            level = 8 * (values[k] - low) // (high - low)
            if level > 7:
                level = 7
        result += ut_scalar_at("▁▂▃▄▅▆▇█", level)
    return result`,
  go: `func sparkline(text string) string {
  line := text + " "
  size := ut_scalar_length(line)
  values := make([]int, size)
  scales := make([]int, size)
  count := 0
  largest := 1
  sign := 1
  scale := 0
  digits := 0
  value := 0
  for i := 0; i < size; i++ {
    c := ut_scalar_at(line, i)
    d := 0
    for d < 10 && ut_scalar_at("0123456789", d) != c {
      d++
    }
    if d < 10 {
      value = value * 10 + d
      digits++
      if scale > 0 {
        scale *= 10
      }
    } else if c == "." {
      scale = 1
    } else if c == "-" {
      sign = -1
    } else if digits > 0 {
      if scale == 0 {
        scale = 1
      }
      values[count] = sign * value
      scales[count] = scale
      if scale > largest {
        largest = scale
      }
      count++
      sign = 1
      scale = 0
      digits = 0
      value = 0
    }
  }
  low := 0
  high := 0
  for j := 0; j < count; j++ {
    x := values[j] * (largest / scales[j])
    values[j] = x
    if j == 0 || x < low {
      low = x
    }
    if j == 0 || x > high {
      high = x
    }
  }
  result := ""
  for k := 0; k < count; k++ {
    level := 0
    if high > low {
      level = 8 * (values[k] - low) / (high - low)
      if level > 7 {
        level = 7
      }
    }
    result += ut_scalar_at("▁▂▃▄▅▆▇█", level)
  }
  return result
}`,
  rust: `fn sparkline(text: &str) -> String {
  let line = format!("{} ", text);
  let size = ut_scalar_length(&line);
  let mut values = vec![0; size as usize];
  let mut scales = vec![0; size as usize];
  let mut count = 0;
  let mut largest = 1;
  let mut sign = 1;
  let mut scale = 0;
  let mut digits = 0;
  let mut value = 0;
  for i in 0..size {
    let c = ut_scalar_at(&line, i);
    let mut d = 0;
    while d < 10 && ut_scalar_at("0123456789", d) != c {
      d += 1;
    }
    if d < 10 {
      value = value * 10 + d;
      digits += 1;
      if scale > 0 {
        scale *= 10;
      }
    } else if c == "." {
      scale = 1;
    } else if c == "-" {
      sign = -1;
    } else if digits > 0 {
      if scale == 0 {
        scale = 1;
      }
      values[count as usize] = sign * value;
      scales[count as usize] = scale;
      if scale > largest {
        largest = scale;
      }
      count += 1;
      sign = 1;
      scale = 0;
      digits = 0;
      value = 0;
    }
  }
  let mut low = 0;
  let mut high = 0;
  for j in 0..count {
    let x = values[j as usize] * (largest / scales[j as usize]);
    values[j as usize] = x;
    if j == 0 || x < low {
      low = x;
    }
    if j == 0 || x > high {
      high = x;
    }
  }
  let mut result = String::new();
  for k in 0..count {
    let mut level = 0;
    if high > low {
      level = 8 * (values[k as usize] - low) / (high - low);
      if level > 7 {
        level = 7;
      }
    }
    result.push_str(&ut_scalar_at("▁▂▃▄▅▆▇█", level));
  }
  return result;
}`,
});
export const inputScanners = [comments, spark];
