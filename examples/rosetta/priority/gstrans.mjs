import { withText } from './strings.mjs';
// Use integer lists for byte strings, including NUL. Render decoded
// bytes in decimal, as in the task. "error" marks invalid bytes,
// unpaired outer quotes, unsupported escapes and dangling prefixes.
const printable = Array.from({ length: 95 }, (_, i) =>
  String.fromCodePoint(i + 32)
).join('');
const controls = '@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_';
const canonical = [...controls]
  .map((c) => `|${c}`)
  .concat(
    [...printable].map((c) => (c === '"' || c === '|' ? `|${c}` : c)),
    '|?'
  );
const encodeByte = (n) => (n < 128 ? '' : '|!') + canonical[n % 128];
const chunks = Array.from({ length: 8 }, (_, i) =>
  Array.from({ length: 32 }, (_, j) => 32 * i + j)
);
const examples = [
  [12, 72, 101, 108, 108, 111, 7, 10, 13],
  [13, 10, 0, 5, 244, 13, 255],
];
const bytes = [...examples, ...chunks, []];
const readings = [
  '|LHello|G|J|M',
  '"|m|j|@|e|!t|m|!|?"',
  ...chunks.map((chunk) => chunk.map(encodeByte).join('')),
  '""',
];
const invalid = ['|', '|!', '|!|!A', '|0', '"no end'];
const inputs = [
  ...bytes.map((b) => [b, printable]),
  [[256], printable],
  ...[...readings, ...invalid].map((text) => [text, printable]),
];
const gst = withText({
  pageid: 20173,
  revision: 416838,
  name: ['encode', 'decode'],
  inputs,
  callees: inputs.map(([arg]) =>
    typeof arg === 'string' ? 'decode' : 'encode'
  ),
  expected: [
    ...bytes.map((b) => b.map(encodeByte).join('')),
    'error',
    ...bytes.map((b) => b.join(' ')),
    ...invalid.map(() => 'error'),
  ],
  javascript: `function encode(data, printable) {
  let out = "";
  const n = data.length;
  for (let i = 0; i < n; i++) {
    let x = data[i];
    if (x < 0 || x > 255) {
      return "error";
    }
    if (x >= 128) {
      out += "|!";
      x -= 128;
    }
    if (x < 32) {
      out += "|";
      out += ut_scalar_at(printable, x + 32);
    } else {
      if (x === 127) {
        out += "|?";
      } else {
        if (x === 34 || x === 124) {
          out += "|";
        }
        out += ut_scalar_at(printable, x - 32);
      }
    }
  }
  return out;
}

function decode(text, printable) {
  let out = "";
  let n = ut_scalar_length(text);
  let i = 0;
  const quote = ut_scalar_at(printable, 2);
  if (n > 0 && ut_scalar_compare(ut_scalar_at(text, 0), quote) === 0) {
    if (n < 2 || ut_scalar_compare(ut_scalar_at(text, n - 1), quote) !== 0) {
      return "error";
    }
    i = 1;
    n -= 1;
  }
  let high = 0;
  let escape = 0;
  while (i < n) {
    const ch = ut_scalar_at(text, i);
    i += 1;
    let x = -1;
    for (let j = 0; j < 95; j++) {
      if (ut_scalar_compare(ut_scalar_at(printable, j), ch) === 0) {
        x = 32 + j;
      }
    }
    if (x < 0) {
      return "error";
    }
    let emit = 1;
    if (escape === 0) {
      if (x === 124) {
        escape = 1;
        emit = 0;
      }
      if (x === 34) {
        return "error";
      }
    } else {
      escape = 0;
      if (x === 33 && high === 0) {
        high = 128;
        emit = 0;
      } else {
        if (x === 63) {
          x = 127;
        } else {
          if ((x >= 64 && x <= 95) || (x >= 97 && x <= 122)) {
            x = x % 32;
          } else {
            if (x !== 124 && x !== 34) {
              return "error";
            }
          }
        }
      }
    }
    if (emit === 1) {
      if (out !== "") {
        out += " ";
      }
      const value = high + x;
      out = \`\${out}\${value}\`;
      high = 0;
    }
  }
  if (escape !== 0 || high !== 0) {
    return "error";
  }
  return out;
}`,
  python: `def encode(data, printable):
    out = ""
    n = len(data)
    for i in range(0, n):
        x = data[i]
        if x < 0 or x > 255:
            return "error"
        if x >= 128:
            out += "|!"
            x -= 128
        if x < 32:
            out += "|"
            out += ut_scalar_at(printable, x + 32)
        else:
            if x == 127:
                out += "|?"
            else:
                if x == 34 or x == 124:
                    out += "|"
                out += ut_scalar_at(printable, x - 32)
    return out

def decode(text, printable):
    out = ""
    n = ut_scalar_length(text)
    i = 0
    quote = ut_scalar_at(printable, 2)
    if n > 0 and ut_scalar_compare(ut_scalar_at(text, 0), quote) == 0:
        if n < 2 or ut_scalar_compare(ut_scalar_at(text, n - 1), quote) != 0:
            return "error"
        i = 1
        n -= 1
    high = 0
    escape = 0
    while i < n:
        ch = ut_scalar_at(text, i)
        i += 1
        x = -1
        for j in range(0, 95):
            if ut_scalar_compare(ut_scalar_at(printable, j), ch) == 0:
                x = 32 + j
        if x < 0:
            return "error"
        emit = 1
        if escape == 0:
            if x == 124:
                escape = 1
                emit = 0
            if x == 34:
                return "error"
        else:
            escape = 0
            if x == 33 and high == 0:
                high = 128
                emit = 0
            else:
                if x == 63:
                    x = 127
                else:
                    if (x >= 64 and x <= 95) or (x >= 97 and x <= 122):
                        x = x % 32
                    else:
                        if x != 124 and x != 34:
                            return "error"
        if emit == 1:
            if out != "":
                out += " "
            value = high + x
            out = f"{out}{value}"
            high = 0
    if escape != 0 or high != 0:
        return "error"
    return out`,
  go: `func encode(data []int, printable string) string {
  out := ""
  n := len(data)
  for i := 0; i < n; i++ {
    x := data[i]
    if x < 0 || x > 255 {
      return "error"
    }
    if x >= 128 {
      out += "|!"
      x -= 128
    }
    if x < 32 {
      out += "|"
      out += ut_scalar_at(printable, x + 32)
    } else {
      if x == 127 {
        out += "|?"
      } else {
        if x == 34 || x == 124 {
          out += "|"
        }
        out += ut_scalar_at(printable, x - 32)
      }
    }
  }
  return out
}

func decode(text string, printable string) string {
  out := ""
  n := ut_scalar_length(text)
  i := 0
  quote := ut_scalar_at(printable, 2)
  if n > 0 && ut_scalar_compare(ut_scalar_at(text, 0), quote) == 0 {
    if n < 2 || ut_scalar_compare(ut_scalar_at(text, n - 1), quote) != 0 {
      return "error"
    }
    i = 1
    n -= 1
  }
  high := 0
  escape := 0
  for i < n {
    ch := ut_scalar_at(text, i)
    i += 1
    x := -1
    for j := 0; j < 95; j++ {
      if ut_scalar_compare(ut_scalar_at(printable, j), ch) == 0 {
        x = 32 + j
      }
    }
    if x < 0 {
      return "error"
    }
    emit := 1
    if escape == 0 {
      if x == 124 {
        escape = 1
        emit = 0
      }
      if x == 34 {
        return "error"
      }
    } else {
      escape = 0
      if x == 33 && high == 0 {
        high = 128
        emit = 0
      } else {
        if x == 63 {
          x = 127
        } else {
          if (x >= 64 && x <= 95) || (x >= 97 && x <= 122) {
            x = x % 32
          } else {
            if x != 124 && x != 34 {
              return "error"
            }
          }
        }
      }
    }
    if emit == 1 {
      if out != "" {
        out += " "
      }
      value := high + x
      out = fmt.Sprintf("%v%v", out, value)
      high = 0
    }
  }
  if escape != 0 || high != 0 {
    return "error"
  }
  return out
}`,
  rust: `fn encode(data: Vec<i64>, printable: &str) -> String {
  let mut out = String::new();
  let n = data.len() as i64;
  for i in 0..n {
    let mut x = data[(i) as usize];
    if x < 0 || x > 255 {
      return String::from("error");
    }
    if x >= 128 {
      out.push_str("|!");
      x -= 128;
    }
    if x < 32 {
      out.push_str("|");
      out.push_str(&ut_scalar_at(printable, x + 32));
    } else {
      if x == 127 {
        out.push_str("|?");
      } else {
        if x == 34 || x == 124 {
          out.push_str("|");
        }
        out.push_str(&ut_scalar_at(printable, x - 32));
      }
    }
  }
  return out;
}

fn decode(text: &str, printable: &str) -> String {
  let mut out = String::new();
  let mut n = ut_scalar_length(text);
  let mut i = 0;
  let quote = ut_scalar_at(printable, 2);
  if n > 0 && ut_scalar_compare(&ut_scalar_at(text, 0), &quote) == 0 {
    if n < 2 || ut_scalar_compare(&ut_scalar_at(text, n - 1), &quote) != 0 {
      return String::from("error");
    }
    i = 1;
    n -= 1;
  }
  let mut high = 0;
  let mut escape = 0;
  while i < n {
    let ch = ut_scalar_at(text, i);
    i += 1;
    let mut x = -1;
    for j in 0..95 {
      if ut_scalar_compare(&ut_scalar_at(printable, j), &ch) == 0 {
        x = 32 + j;
      }
    }
    if x < 0 {
      return String::from("error");
    }
    let mut emit = 1;
    if escape == 0 {
      if x == 124 {
        escape = 1;
        emit = 0;
      }
      if x == 34 {
        return String::from("error");
      }
    } else {
      escape = 0;
      if x == 33 && high == 0 {
        high = 128;
        emit = 0;
      } else {
        if x == 63 {
          x = 127;
        } else {
          if (x >= 64 && x <= 95) || (x >= 97 && x <= 122) {
            x = x % 32;
          } else {
            if x != 124 && x != 34 {
              return String::from("error");
            }
          }
        }
      }
    }
    if emit == 1 {
      if out != "" {
        out.push_str(" ");
      }
      let value = high + x;
      out = format!("{}{}", out, value);
      high = 0;
    }
  }
  if escape != 0 || high != 0 {
    return String::from("error");
  }
  return out;
}`,
});
export const gstrans = [gst];
