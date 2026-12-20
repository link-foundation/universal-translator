import { withText } from './strings.mjs';
// Valid single S-expressions, without escaped quotes. Numeric atoms
// are signed integers or plain decimals with up to 14 digits.
// The oracle reads a nested array and prints it recursively.
const inputs = [
  '((data "quoted data" 123 4.5)\n (data (!@# (4.5) "(more" "data)")))',
  '()',
  '(foo ( ) (((42))))',
  '("two\nlines"\t"()" ""  +000123 -001.0250 1.0 .75 -0.003)',
  '(🍎 "一\t二" - + . ... 3x 12.3.4 "123" #%)',
  '  (one\r\n(two)(three))  ',
  '-003.5',
].map((text) => [text, '"']);
function expected([text]) {
  const tokens = text.match(/"[^"]*"|[()]|[^\s()"]+/gu);
  let i = 0;
  function read() {
    const token = tokens[i++];
    if (token === '(') {
      const list = [];
      while (tokens[i] !== ')') {
        list.push(read());
      }
      i++;
      return list;
    }
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(token)) {
      return { value: Number(token), places: token.split('.')[1]?.length };
    }
    return token;
  }
  function write(node, depth) {
    if (Array.isArray(node)) {
      return `(${node
        .map((child) => write(child, depth + 1))
        .join(`\n${' '.repeat(depth + 1)}`)})`;
    }
    if (typeof node === 'string') {
      return node;
    }
    return node.places === undefined
      ? String(node.value)
      : node.value.toFixed(Math.max(node.places, 1));
  }
  return write(read(), 0);
}
// Flat tree with matching list boundaries. Text leaves reference
// immutable scalar slices. Numeric leaves store a sign, integer
// mantissa and decimal scale. The writer walks the stored nodes.
const task = withText({
  pageid: 7936,
  revision: 420175,
  inputs,
  expected: inputs.map(expected),
  name: `pretty`,
  javascript: `function pretty(source, quote) {
  let out = "";
  const size = ut_scalar_length(source);
  const kind = new Array(size).fill(0);
  const links = new Array(size).fill(0);
  const stack = new Array(size).fill(0);
  const starts = new Array(size).fill(0);
  const ends = new Array(size).fill(0);
  const numbers = new Array(size).fill(0);
  const negative = new Array(size).fill(0);
  const scales = new Array(size).fill(0);
  let pos = 0;
  let count = 0;
  let depth = 0;
  while (pos < size) {
    const ch = ut_scalar_at(source, pos);
    if (ut_scalar_compare(ch, " ") <= 0) {
      pos += 1;
    } else {
      if (ut_scalar_compare(ch, "(") === 0) {
        stack[depth] = count;
        depth += 1;
        kind[count] = 1;
        pos += 1;
      } else {
        if (ut_scalar_compare(ch, ")") === 0) {
          depth -= 1;
          const first = stack[depth];
          links[first] = count;
          kind[count] = 2;
          pos += 1;
        } else {
          kind[count] = 3;
          starts[count] = pos;
          if (ut_scalar_compare(ch, quote) === 0) {
            pos += 1;
            while (ut_scalar_compare(ut_scalar_at(source, pos), quote) !== 0) {
              pos += 1;
            }
            pos += 1;
          } else {
            let valid = 1;
            let digits = 0;
            let point = 0;
            let more = 1;
            if (ut_scalar_compare(ch, "-") === 0) {
              negative[count] = 1;
              pos += 1;
            }
            if (ut_scalar_compare(ch, "+") === 0) {
              pos += 1;
            }
            while (pos < size && more === 1) {
              const item = ut_scalar_at(source, pos);
              if (ut_scalar_compare(item, " ") <= 0 || ut_scalar_compare(item, "(") === 0 || ut_scalar_compare(item, ")") === 0 || ut_scalar_compare(item, quote) === 0) {
                more = 0;
              } else {
                if (ut_scalar_compare(item, ".") === 0 && point === 0) {
                  point = 1;
                } else {
                  let digit = 0;
                  while (digit < 10 && ut_scalar_compare(item, ut_scalar_at("0123456789", digit)) !== 0) {
                    digit += 1;
                  }
                  if (digit < 10 && digits < 14) {
                    numbers[count] = numbers[count] * 10 + digit;
                    digits += 1;
                    scales[count] += point;
                  } else {
                    valid = 0;
                  }
                }
                pos += 1;
              }
            }
            if (valid === 1 && digits > 0) {
              kind[count] = 4;
              if (point === 1 && scales[count] === 0) {
                scales[count] = 1;
                numbers[count] = numbers[count] * 10;
              }
            }
          }
          ends[count] = pos;
        }
      }
      count += 1;
    }
  }
  let i = 0;
  while (i < count) {
    if (i > 0 && kind[i - 1] !== 1 && kind[i] !== 2) {
      out += "\\n";
      let indent = 0;
      while (indent < depth) {
        out += " ";
        indent += 1;
      }
    }
    if (kind[i] === 1) {
      if (links[i] === i + 1) {
        out += "()";
        i += 1;
      } else {
        out += "(";
        depth += 1;
      }
    } else {
      if (kind[i] === 2) {
        out += ")";
        depth -= 1;
      } else {
        if (kind[i] === 3) {
          out += ut_scalar_slice(source, starts[i], ends[i]);
        } else {
          const value = numbers[i];
          if (negative[i] === 1 && value > 0) {
            out += "-";
          }
          let unit = 1;
          let places = scales[i];
          while (places > 0) {
            unit = unit * 10;
            places -= 1;
          }
          const whole = Math.floor(value / unit);
          out = \`\${out}\${whole}\`;
          if (unit > 1) {
            out += ".";
            while (unit > 1) {
              unit = Math.floor(unit / 10);
              const part = Math.floor(value / unit) % 10;
              out = \`\${out}\${part}\`;
            }
          }
        }
      }
    }
    i += 1;
  }
  return out;
}`,
  python: `def pretty(source, quote):
    out = ""
    size = ut_scalar_length(source)
    kind = [0] * (size)
    links = [0] * (size)
    stack = [0] * (size)
    starts = [0] * (size)
    ends = [0] * (size)
    numbers = [0] * (size)
    negative = [0] * (size)
    scales = [0] * (size)
    pos = 0
    count = 0
    depth = 0
    while pos < size:
        ch = ut_scalar_at(source, pos)
        if ut_scalar_compare(ch, " ") <= 0:
            pos += 1
        else:
            if ut_scalar_compare(ch, "(") == 0:
                stack[depth] = count
                depth += 1
                kind[count] = 1
                pos += 1
            else:
                if ut_scalar_compare(ch, ")") == 0:
                    depth -= 1
                    first = stack[depth]
                    links[first] = count
                    kind[count] = 2
                    pos += 1
                else:
                    kind[count] = 3
                    starts[count] = pos
                    if ut_scalar_compare(ch, quote) == 0:
                        pos += 1
                        while ut_scalar_compare(ut_scalar_at(source, pos), quote) != 0:
                            pos += 1
                        pos += 1
                    else:
                        valid = 1
                        digits = 0
                        point = 0
                        more = 1
                        if ut_scalar_compare(ch, "-") == 0:
                            negative[count] = 1
                            pos += 1
                        if ut_scalar_compare(ch, "+") == 0:
                            pos += 1
                        while pos < size and more == 1:
                            item = ut_scalar_at(source, pos)
                            if ut_scalar_compare(item, " ") <= 0 or ut_scalar_compare(item, "(") == 0 or ut_scalar_compare(item, ")") == 0 or ut_scalar_compare(item, quote) == 0:
                                more = 0
                            else:
                                if ut_scalar_compare(item, ".") == 0 and point == 0:
                                    point = 1
                                else:
                                    digit = 0
                                    while digit < 10 and ut_scalar_compare(item, ut_scalar_at("0123456789", digit)) != 0:
                                        digit += 1
                                    if digit < 10 and digits < 14:
                                        numbers[count] = numbers[count] * 10 + digit
                                        digits += 1
                                        scales[count] += point
                                    else:
                                        valid = 0
                                pos += 1
                        if valid == 1 and digits > 0:
                            kind[count] = 4
                            if point == 1 and scales[count] == 0:
                                scales[count] = 1
                                numbers[count] = numbers[count] * 10
                    ends[count] = pos
            count += 1
    i = 0
    while i < count:
        if i > 0 and kind[i - 1] != 1 and kind[i] != 2:
            out += "\\n"
            indent = 0
            while indent < depth:
                out += " "
                indent += 1
        if kind[i] == 1:
            if links[i] == i + 1:
                out += "()"
                i += 1
            else:
                out += "("
                depth += 1
        else:
            if kind[i] == 2:
                out += ")"
                depth -= 1
            else:
                if kind[i] == 3:
                    out += ut_scalar_slice(source, starts[i], ends[i])
                else:
                    value = numbers[i]
                    if negative[i] == 1 and value > 0:
                        out += "-"
                    unit = 1
                    places = scales[i]
                    while places > 0:
                        unit = unit * 10
                        places -= 1
                    whole = value // unit
                    out = f"{out}{whole}"
                    if unit > 1:
                        out += "."
                        while unit > 1:
                            unit = unit // 10
                            part = value // unit % 10
                            out = f"{out}{part}"
        i += 1
    return out`,
  go: `func pretty(source string, quote string) string {
  out := ""
  size := ut_scalar_length(source)
  kind := make([]int, size)
  links := make([]int, size)
  stack := make([]int, size)
  starts := make([]int, size)
  ends := make([]int, size)
  numbers := make([]int, size)
  negative := make([]int, size)
  scales := make([]int, size)
  pos := 0
  count := 0
  depth := 0
  for pos < size {
    ch := ut_scalar_at(source, pos)
    if ut_scalar_compare(ch, " ") <= 0 {
      pos += 1
    } else {
      if ut_scalar_compare(ch, "(") == 0 {
        stack[depth] = count
        depth += 1
        kind[count] = 1
        pos += 1
      } else {
        if ut_scalar_compare(ch, ")") == 0 {
          depth -= 1
          first := stack[depth]
          links[first] = count
          kind[count] = 2
          pos += 1
        } else {
          kind[count] = 3
          starts[count] = pos
          if ut_scalar_compare(ch, quote) == 0 {
            pos += 1
            for ut_scalar_compare(ut_scalar_at(source, pos), quote) != 0 {
              pos += 1
            }
            pos += 1
          } else {
            valid := 1
            digits := 0
            point := 0
            more := 1
            if ut_scalar_compare(ch, "-") == 0 {
              negative[count] = 1
              pos += 1
            }
            if ut_scalar_compare(ch, "+") == 0 {
              pos += 1
            }
            for pos < size && more == 1 {
              item := ut_scalar_at(source, pos)
              if ut_scalar_compare(item, " ") <= 0 || ut_scalar_compare(item, "(") == 0 || ut_scalar_compare(item, ")") == 0 || ut_scalar_compare(item, quote) == 0 {
                more = 0
              } else {
                if ut_scalar_compare(item, ".") == 0 && point == 0 {
                  point = 1
                } else {
                  digit := 0
                  for digit < 10 && ut_scalar_compare(item, ut_scalar_at("0123456789", digit)) != 0 {
                    digit += 1
                  }
                  if digit < 10 && digits < 14 {
                    numbers[count] = numbers[count] * 10 + digit
                    digits += 1
                    scales[count] += point
                  } else {
                    valid = 0
                  }
                }
                pos += 1
              }
            }
            if valid == 1 && digits > 0 {
              kind[count] = 4
              if point == 1 && scales[count] == 0 {
                scales[count] = 1
                numbers[count] = numbers[count] * 10
              }
            }
          }
          ends[count] = pos
        }
      }
      count += 1
    }
  }
  i := 0
  for i < count {
    if i > 0 && kind[i - 1] != 1 && kind[i] != 2 {
      out += "\\n"
      indent := 0
      for indent < depth {
        out += " "
        indent += 1
      }
    }
    if kind[i] == 1 {
      if links[i] == i + 1 {
        out += "()"
        i += 1
      } else {
        out += "("
        depth += 1
      }
    } else {
      if kind[i] == 2 {
        out += ")"
        depth -= 1
      } else {
        if kind[i] == 3 {
          out += ut_scalar_slice(source, starts[i], ends[i])
        } else {
          value := numbers[i]
          if negative[i] == 1 && value > 0 {
            out += "-"
          }
          unit := 1
          places := scales[i]
          for places > 0 {
            unit = unit * 10
            places -= 1
          }
          whole := value / unit
          out = fmt.Sprintf("%v%v", out, whole)
          if unit > 1 {
            out += "."
            for unit > 1 {
              unit = unit / 10
              part := value / unit % 10
              out = fmt.Sprintf("%v%v", out, part)
            }
          }
        }
      }
    }
    i += 1
  }
  return out
}`,
  rust: `fn pretty(source: &str, quote: &str) -> String {
  let mut out = String::new();
  let size = ut_scalar_length(source);
  let mut kind = vec![0; (size) as usize];
  let mut links = vec![0; (size) as usize];
  let mut stack = vec![0; (size) as usize];
  let mut starts = vec![0; (size) as usize];
  let mut ends = vec![0; (size) as usize];
  let mut numbers = vec![0; (size) as usize];
  let mut negative = vec![0; (size) as usize];
  let mut scales = vec![0; (size) as usize];
  let mut pos = 0;
  let mut count = 0;
  let mut depth = 0;
  while pos < size {
    let ch = ut_scalar_at(source, pos);
    if ut_scalar_compare(&ch, " ") <= 0 {
      pos += 1;
    } else {
      if ut_scalar_compare(&ch, "(") == 0 {
        stack[(depth) as usize] = count;
        depth += 1;
        kind[(count) as usize] = 1;
        pos += 1;
      } else {
        if ut_scalar_compare(&ch, ")") == 0 {
          depth -= 1;
          let first = stack[(depth) as usize];
          links[(first) as usize] = count;
          kind[(count) as usize] = 2;
          pos += 1;
        } else {
          kind[(count) as usize] = 3;
          starts[(count) as usize] = pos;
          if ut_scalar_compare(&ch, quote) == 0 {
            pos += 1;
            while ut_scalar_compare(&ut_scalar_at(source, pos), quote) != 0 {
              pos += 1;
            }
            pos += 1;
          } else {
            let mut valid = 1;
            let mut digits = 0;
            let mut point = 0;
            let mut more = 1;
            if ut_scalar_compare(&ch, "-") == 0 {
              negative[(count) as usize] = 1;
              pos += 1;
            }
            if ut_scalar_compare(&ch, "+") == 0 {
              pos += 1;
            }
            while pos < size && more == 1 {
              let item = ut_scalar_at(source, pos);
              if ut_scalar_compare(&item, " ") <= 0 || ut_scalar_compare(&item, "(") == 0 || ut_scalar_compare(&item, ")") == 0 || ut_scalar_compare(&item, quote) == 0 {
                more = 0;
              } else {
                if ut_scalar_compare(&item, ".") == 0 && point == 0 {
                  point = 1;
                } else {
                  let mut digit = 0;
                  while digit < 10 && ut_scalar_compare(&item, &ut_scalar_at("0123456789", digit)) != 0 {
                    digit += 1;
                  }
                  if digit < 10 && digits < 14 {
                    numbers[(count) as usize] = numbers[(count) as usize] * 10 + digit;
                    digits += 1;
                    scales[(count) as usize] += point;
                  } else {
                    valid = 0;
                  }
                }
                pos += 1;
              }
            }
            if valid == 1 && digits > 0 {
              kind[(count) as usize] = 4;
              if point == 1 && scales[(count) as usize] == 0 {
                scales[(count) as usize] = 1;
                numbers[(count) as usize] = numbers[(count) as usize] * 10;
              }
            }
          }
          ends[(count) as usize] = pos;
        }
      }
      count += 1;
    }
  }
  let mut i = 0;
  while i < count {
    if i > 0 && kind[(i - 1) as usize] != 1 && kind[(i) as usize] != 2 {
      out.push_str("\\n");
      let mut indent = 0;
      while indent < depth {
        out.push_str(" ");
        indent += 1;
      }
    }
    if kind[(i) as usize] == 1 {
      if links[(i) as usize] == i + 1 {
        out.push_str("()");
        i += 1;
      } else {
        out.push_str("(");
        depth += 1;
      }
    } else {
      if kind[(i) as usize] == 2 {
        out.push_str(")");
        depth -= 1;
      } else {
        if kind[(i) as usize] == 3 {
          out.push_str(&ut_scalar_slice(source, starts[i], ends[i]));
        } else {
          let value = numbers[(i) as usize];
          if negative[(i) as usize] == 1 && value > 0 {
            out.push_str("-");
          }
          let mut unit = 1;
          let mut places = scales[(i) as usize];
          while places > 0 {
            unit = unit * 10;
            places -= 1;
          }
          let whole = value / unit;
          out = format!("{}{}", out, whole);
          if unit > 1 {
            out.push_str(".");
            while unit > 1 {
              unit = unit / 10;
              let part = value / unit % 10;
              out = format!("{}{}", out, part);
            }
          }
        }
      }
    }
    i += 1;
  }
  return out;
}`,
});
export const expressionTrees = [task];
