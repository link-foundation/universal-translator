import { withText } from './strings.mjs';
import { parseDecimal, render } from './decimal-suffixes.mjs';
// Retain the six input lines verbatim. Check the minimum accepted
// abbreviations, mixed suffixes and zero factorial independently.
const inputs = [
  '2greatGRo   24Gros  288Doz  1,728pairs  172.8SCOre',
  '1,567      +1.567k    0.1567e-2m',
  '25.123kK    25.123m   2.5123e-00002G',
  '25.123kiKI  25.123Mi  2.5123e-00002Gi  +.25123E-7Ei',
  '-.25123e-34Vikki      2e-77gooGols',
  '9!   9!!   9!!!   9!!!!   9!!!!!   9!!!!!!   9!!!!!!!   9!!!!!!!!   9!!!!!!!!!',
  '3pair 3sco 3DOZ 3GR 3greatgr 1googol',
  '123GKi 12.3GiGG .78E100e 1P 1E 0! 5! 8!!! 9!!!!!!!!!! 0K',
].map((s) => [s]);
const named = [
  ['pairs', 2n],
  ['scores', 20n],
  ['dozens', 12n],
  ['gross', 144n],
  ['greatgross', 1728n],
  ['googols', 10n ** 100n],
];
function expand(token) {
  const { sign, mantissa, scale, tail } = parseDecimal(token);
  let value = mantissa;
  const suffix = tail.toLowerCase();
  const namedEntry = named.find(
    ([key]) => suffix.length > 1 && key.startsWith(suffix)
  );
  if (namedEntry) {
    value *= namedEntry[1];
  } else if (suffix.startsWith('!')) {
    value = 1n;
    for (let k = mantissa; k > 1n; k -= BigInt(suffix.length)) {
      value *= k;
    }
  } else {
    for (const [, unit, binary] of suffix.matchAll(/([kmgtpezyxwvu])(i?)/gu)) {
      value *=
        (binary ? 1024n : 1000n) ** BigInt('kmgtpezyxwvu'.indexOf(unit) + 1);
    }
  }
  const [whole, fraction = ''] = render(value, scale).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/gu, ',');
  const digits = fraction.replace(/0+$/u, '');
  return (sign === '-' ? '-' : '') + grouped + (digits ? `.${digits}` : '');
}
// Valid whitespace-separated decimal tokens. Multifactorial inputs
// are nonnegative integers. The step size is the full suffix length.
const task = withText({
  pageid: 12125,
  revision: 417494,
  inputs,
  expected: inputs.map(
    ([line]) => `${line}\n${line.split(/ +/u).map(expand).join('  ')}`
  ),
  name: `expand`,
  javascript: `function expand(source) {
  let out = "";
  out += source;
  out += "\\n";
  const size = ut_scalar_length(source);
  const digits = new Array(size * 40 + 128).fill(0);
  let start = 0;
  let count = 0;
  while (start < size) {
    if (ut_scalar_compare(ut_scalar_at(source, start), " ") <= 0) {
      start += 1;
    } else {
      if (count > 0) {
        out += "  ";
      }
      count += 1;
      let stop = start;
      while (stop < size && ut_scalar_compare(ut_scalar_at(source, stop), " ") > 0) {
        stop += 1;
      }
      let scale = 0;
      let point = 0;
      let power = 0;
      let expSign = 1;
      let length = 0;
      let sign = 0;
      let pos = start;
      let reading = 1;
      while (pos < stop && reading === 1) {
        const ch = ut_scalar_at(source, pos);
        if (ut_scalar_compare(ch, ",") === 0) {
          pos += 1;
        } else {
          if (ut_scalar_compare(ch, ".") === 0) {
            point = 1;
            pos += 1;
          } else {
            if (ut_scalar_compare(ch, "-") === 0 || ut_scalar_compare(ch, "+") === 0) {
              if (ut_scalar_compare(ch, "-") === 0) {
                sign = -1;
              } else {
                sign = 1;
              }
              pos += 1;
            } else {
              let d = 0;
              while (d < 10 && ut_scalar_compare(ch, ut_scalar_at("0123456789", d)) !== 0) {
                d += 1;
              }
              if (d === 10) {
                reading = 0;
              } else {
                digits[length] = d;
                length += 1;
                scale += point;
                pos += 1;
              }
            }
          }
        }
      }
      if (pos + 1 < stop) {
        const marker = ut_scalar_at(source, pos);
        const following = ut_scalar_at(source, pos + 1);
        if ((ut_scalar_compare(marker, "e") === 0 || ut_scalar_compare(marker, "E") === 0) && ut_scalar_compare(following, "9") <= 0) {
          pos += 1;
          if (ut_scalar_compare(following, "-") === 0) {
            expSign = -1;
            pos += 1;
          }
          if (ut_scalar_compare(following, "+") === 0) {
            pos += 1;
          }
          let scanning = 1;
          while (pos < stop && scanning === 1) {
            const item = ut_scalar_at(source, pos);
            let index = 0;
            while (index < 10 && ut_scalar_compare(item, ut_scalar_at("0123456789", index)) !== 0) {
              index += 1;
            }
            if (index < 10) {
              power = power * 10 + index;
              pos += 1;
            } else {
              scanning = 0;
            }
          }
        }
      }
      scale -= expSign * power;
      let left = 0;
      while (left * 2 < length) {
        const right = length - 1 - left;
        const swap = digits[right];
        digits[right] = digits[left];
        digits[left] = swap;
        left += 1;
      }
      while (length > 1 && digits[length - 1] === 0) {
        length -= 1;
      }
      if (sign === -1) {
        out += "-";
      }
      let suffix = "";
      while (pos < stop) {
        const letter = ut_scalar_at(source, pos);
        let code = 0;
        while (code < 26 && ut_scalar_compare(letter, ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", code)) !== 0) {
          code += 1;
        }
        if (code < 26) {
          suffix += ut_scalar_at("abcdefghijklmnopqrstuvwxyz", code);
        } else {
          suffix += letter;
        }
        pos += 1;
      }
      const width = ut_scalar_length(suffix);
      let factor = 1;
      let step = 0;
      let times = 1;
      let unit = 0;
      if (width > 0) {
        const first = ut_scalar_at(suffix, 0);
        const prefix = ut_scalar_slice(suffix, 0, 2);
        if (ut_scalar_compare(first, "!") === 0) {
          step = width;
          factor = 0;
          while (length > 0) {
            length -= 1;
            factor = factor * 10 + digits[length];
          }
          length = 1;
          digits[0] = 1;
          times = 0;
        }
        if (ut_scalar_compare(prefix, "pa") === 0) {
          factor = 2;
        }
        if (ut_scalar_compare(prefix, "sc") === 0) {
          factor = 20;
        }
        if (ut_scalar_compare(prefix, "do") === 0) {
          factor = 12;
        }
        if (ut_scalar_compare(prefix, "gr") === 0) {
          factor = 144;
          if (width >= 7) {
            factor = 1728;
          }
        }
        if (ut_scalar_compare(prefix, "go") === 0) {
          scale -= 100;
        }
        if (step === 0 && factor === 1 && ut_scalar_compare(prefix, "go") !== 0) {
          while (unit < width) {
            const symbol = ut_scalar_at(suffix, unit);
            let level = 0;
            while (level < 12 && ut_scalar_compare(symbol, ut_scalar_at("kmgtpezyxwvu", level)) !== 0) {
              level += 1;
            }
            unit += 1;
            if (unit < width && ut_scalar_compare(ut_scalar_at(suffix, unit), "i") === 0) {
              if (factor === 1) {
                times = 0;
                factor = 1024;
              }
              times += level + 1;
              unit += 1;
            } else {
              scale -= 3 * (level + 1);
            }
          }
        }
      }
      while (times > 0 || (step > 0 && factor > 1)) {
        let carry = 0;
        for (let k = 0; k < length; k++) {
          const product = digits[k] * factor + carry;
          digits[k] = product % 10;
          carry = Math.floor(product / 10);
        }
        while (carry > 0) {
          digits[length] = carry % 10;
          length += 1;
          carry = Math.floor(carry / 10);
        }
        if (step > 0) {
          factor -= step;
        } else {
          times -= 1;
        }
      }
      if (length === 1 && digits[0] === 0) {
        scale = 0;
      }
      let low = 0;
      while (low < scale && low < length && digits[low] === 0) {
        low += 1;
      }
      let cursor = length - 1;
      if (cursor < scale) {
        cursor = scale;
      }
      while (cursor >= low || cursor >= scale) {
        if (cursor === scale - 1) {
          out += ".";
        }
        let shown = 0;
        if (cursor >= 0 && cursor < length) {
          shown = digits[cursor];
        }
        out = \`\${out}\${shown}\`;
        if (cursor > scale && (cursor - scale) % 3 === 0) {
          out += ",";
        }
        cursor -= 1;
      }
      start = stop;
    }
  }
  return out;
}`,
  python: `def expand(source):
    out = ""
    out += source
    out += "\\n"
    size = ut_scalar_length(source)
    digits = [0] * (size * 40 + 128)
    start = 0
    count = 0
    while start < size:
        if ut_scalar_compare(ut_scalar_at(source, start), " ") <= 0:
            start += 1
        else:
            if count > 0:
                out += "  "
            count += 1
            stop = start
            while stop < size and ut_scalar_compare(ut_scalar_at(source, stop), " ") > 0:
                stop += 1
            scale = 0
            point = 0
            power = 0
            expSign = 1
            length = 0
            sign = 0
            pos = start
            reading = 1
            while pos < stop and reading == 1:
                ch = ut_scalar_at(source, pos)
                if ut_scalar_compare(ch, ",") == 0:
                    pos += 1
                else:
                    if ut_scalar_compare(ch, ".") == 0:
                        point = 1
                        pos += 1
                    else:
                        if ut_scalar_compare(ch, "-") == 0 or ut_scalar_compare(ch, "+") == 0:
                            if ut_scalar_compare(ch, "-") == 0:
                                sign = -1
                            else:
                                sign = 1
                            pos += 1
                        else:
                            d = 0
                            while d < 10 and ut_scalar_compare(ch, ut_scalar_at("0123456789", d)) != 0:
                                d += 1
                            if d == 10:
                                reading = 0
                            else:
                                digits[length] = d
                                length += 1
                                scale += point
                                pos += 1
            if pos + 1 < stop:
                marker = ut_scalar_at(source, pos)
                following = ut_scalar_at(source, pos + 1)
                if (ut_scalar_compare(marker, "e") == 0 or ut_scalar_compare(marker, "E") == 0) and ut_scalar_compare(following, "9") <= 0:
                    pos += 1
                    if ut_scalar_compare(following, "-") == 0:
                        expSign = -1
                        pos += 1
                    if ut_scalar_compare(following, "+") == 0:
                        pos += 1
                    scanning = 1
                    while pos < stop and scanning == 1:
                        item = ut_scalar_at(source, pos)
                        index = 0
                        while index < 10 and ut_scalar_compare(item, ut_scalar_at("0123456789", index)) != 0:
                            index += 1
                        if index < 10:
                            power = power * 10 + index
                            pos += 1
                        else:
                            scanning = 0
            scale -= expSign * power
            left = 0
            while left * 2 < length:
                right = length - 1 - left
                swap = digits[right]
                digits[right] = digits[left]
                digits[left] = swap
                left += 1
            while length > 1 and digits[length - 1] == 0:
                length -= 1
            if sign == -1:
                out += "-"
            suffix = ""
            while pos < stop:
                letter = ut_scalar_at(source, pos)
                code = 0
                while code < 26 and ut_scalar_compare(letter, ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", code)) != 0:
                    code += 1
                if code < 26:
                    suffix += ut_scalar_at("abcdefghijklmnopqrstuvwxyz", code)
                else:
                    suffix += letter
                pos += 1
            width = ut_scalar_length(suffix)
            factor = 1
            step = 0
            times = 1
            unit = 0
            if width > 0:
                first = ut_scalar_at(suffix, 0)
                prefix = ut_scalar_slice(suffix, 0, 2)
                if ut_scalar_compare(first, "!") == 0:
                    step = width
                    factor = 0
                    while length > 0:
                        length -= 1
                        factor = factor * 10 + digits[length]
                    length = 1
                    digits[0] = 1
                    times = 0
                if ut_scalar_compare(prefix, "pa") == 0:
                    factor = 2
                if ut_scalar_compare(prefix, "sc") == 0:
                    factor = 20
                if ut_scalar_compare(prefix, "do") == 0:
                    factor = 12
                if ut_scalar_compare(prefix, "gr") == 0:
                    factor = 144
                    if width >= 7:
                        factor = 1728
                if ut_scalar_compare(prefix, "go") == 0:
                    scale -= 100
                if step == 0 and factor == 1 and ut_scalar_compare(prefix, "go") != 0:
                    while unit < width:
                        symbol = ut_scalar_at(suffix, unit)
                        level = 0
                        while level < 12 and ut_scalar_compare(symbol, ut_scalar_at("kmgtpezyxwvu", level)) != 0:
                            level += 1
                        unit += 1
                        if unit < width and ut_scalar_compare(ut_scalar_at(suffix, unit), "i") == 0:
                            if factor == 1:
                                times = 0
                                factor = 1024
                            times += level + 1
                            unit += 1
                        else:
                            scale -= 3 * (level + 1)
            while times > 0 or (step > 0 and factor > 1):
                carry = 0
                for k in range(0, length):
                    product = digits[k] * factor + carry
                    digits[k] = product % 10
                    carry = product // 10
                while carry > 0:
                    digits[length] = carry % 10
                    length += 1
                    carry = carry // 10
                if step > 0:
                    factor -= step
                else:
                    times -= 1
            if length == 1 and digits[0] == 0:
                scale = 0
            low = 0
            while low < scale and low < length and digits[low] == 0:
                low += 1
            cursor = length - 1
            if cursor < scale:
                cursor = scale
            while cursor >= low or cursor >= scale:
                if cursor == scale - 1:
                    out += "."
                shown = 0
                if cursor >= 0 and cursor < length:
                    shown = digits[cursor]
                out = f"{out}{shown}"
                if cursor > scale and (cursor - scale) % 3 == 0:
                    out += ","
                cursor -= 1
            start = stop
    return out`,
  go: `func expand(source string) string {
  out := ""
  out += source
  out += "\\n"
  size := ut_scalar_length(source)
  digits := make([]int, size * 40 + 128)
  start := 0
  count := 0
  for start < size {
    if ut_scalar_compare(ut_scalar_at(source, start), " ") <= 0 {
      start += 1
    } else {
      if count > 0 {
        out += "  "
      }
      count += 1
      stop := start
      for stop < size && ut_scalar_compare(ut_scalar_at(source, stop), " ") > 0 {
        stop += 1
      }
      scale := 0
      point := 0
      power := 0
      expSign := 1
      length := 0
      sign := 0
      pos := start
      reading := 1
      for pos < stop && reading == 1 {
        ch := ut_scalar_at(source, pos)
        if ut_scalar_compare(ch, ",") == 0 {
          pos += 1
        } else {
          if ut_scalar_compare(ch, ".") == 0 {
            point = 1
            pos += 1
          } else {
            if ut_scalar_compare(ch, "-") == 0 || ut_scalar_compare(ch, "+") == 0 {
              if ut_scalar_compare(ch, "-") == 0 {
                sign = -1
              } else {
                sign = 1
              }
              pos += 1
            } else {
              d := 0
              for d < 10 && ut_scalar_compare(ch, ut_scalar_at("0123456789", d)) != 0 {
                d += 1
              }
              if d == 10 {
                reading = 0
              } else {
                digits[length] = d
                length += 1
                scale += point
                pos += 1
              }
            }
          }
        }
      }
      if pos + 1 < stop {
        marker := ut_scalar_at(source, pos)
        following := ut_scalar_at(source, pos + 1)
        if (ut_scalar_compare(marker, "e") == 0 || ut_scalar_compare(marker, "E") == 0) && ut_scalar_compare(following, "9") <= 0 {
          pos += 1
          if ut_scalar_compare(following, "-") == 0 {
            expSign = -1
            pos += 1
          }
          if ut_scalar_compare(following, "+") == 0 {
            pos += 1
          }
          scanning := 1
          for pos < stop && scanning == 1 {
            item := ut_scalar_at(source, pos)
            index := 0
            for index < 10 && ut_scalar_compare(item, ut_scalar_at("0123456789", index)) != 0 {
              index += 1
            }
            if index < 10 {
              power = power * 10 + index
              pos += 1
            } else {
              scanning = 0
            }
          }
        }
      }
      scale -= expSign * power
      left := 0
      for left * 2 < length {
        right := length - 1 - left
        swap := digits[right]
        digits[right] = digits[left]
        digits[left] = swap
        left += 1
      }
      for length > 1 && digits[length - 1] == 0 {
        length -= 1
      }
      if sign == -1 {
        out += "-"
      }
      suffix := ""
      for pos < stop {
        letter := ut_scalar_at(source, pos)
        code := 0
        for code < 26 && ut_scalar_compare(letter, ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", code)) != 0 {
          code += 1
        }
        if code < 26 {
          suffix += ut_scalar_at("abcdefghijklmnopqrstuvwxyz", code)
        } else {
          suffix += letter
        }
        pos += 1
      }
      width := ut_scalar_length(suffix)
      factor := 1
      step := 0
      times := 1
      unit := 0
      if width > 0 {
        first := ut_scalar_at(suffix, 0)
        prefix := ut_scalar_slice(suffix, 0, 2)
        if ut_scalar_compare(first, "!") == 0 {
          step = width
          factor = 0
          for length > 0 {
            length -= 1
            factor = factor * 10 + digits[length]
          }
          length = 1
          digits[0] = 1
          times = 0
        }
        if ut_scalar_compare(prefix, "pa") == 0 {
          factor = 2
        }
        if ut_scalar_compare(prefix, "sc") == 0 {
          factor = 20
        }
        if ut_scalar_compare(prefix, "do") == 0 {
          factor = 12
        }
        if ut_scalar_compare(prefix, "gr") == 0 {
          factor = 144
          if width >= 7 {
            factor = 1728
          }
        }
        if ut_scalar_compare(prefix, "go") == 0 {
          scale -= 100
        }
        if step == 0 && factor == 1 && ut_scalar_compare(prefix, "go") != 0 {
          for unit < width {
            symbol := ut_scalar_at(suffix, unit)
            level := 0
            for level < 12 && ut_scalar_compare(symbol, ut_scalar_at("kmgtpezyxwvu", level)) != 0 {
              level += 1
            }
            unit += 1
            if unit < width && ut_scalar_compare(ut_scalar_at(suffix, unit), "i") == 0 {
              if factor == 1 {
                times = 0
                factor = 1024
              }
              times += level + 1
              unit += 1
            } else {
              scale -= 3 * (level + 1)
            }
          }
        }
      }
      for times > 0 || (step > 0 && factor > 1) {
        carry := 0
        for k := 0; k < length; k++ {
          product := digits[k] * factor + carry
          digits[k] = product % 10
          carry = product / 10
        }
        for carry > 0 {
          digits[length] = carry % 10
          length += 1
          carry = carry / 10
        }
        if step > 0 {
          factor -= step
        } else {
          times -= 1
        }
      }
      if length == 1 && digits[0] == 0 {
        scale = 0
      }
      low := 0
      for low < scale && low < length && digits[low] == 0 {
        low += 1
      }
      cursor := length - 1
      if cursor < scale {
        cursor = scale
      }
      for cursor >= low || cursor >= scale {
        if cursor == scale - 1 {
          out += "."
        }
        shown := 0
        if cursor >= 0 && cursor < length {
          shown = digits[cursor]
        }
        out = fmt.Sprintf("%v%v", out, shown)
        if cursor > scale && (cursor - scale) % 3 == 0 {
          out += ","
        }
        cursor -= 1
      }
      start = stop
    }
  }
  return out
}`,
  rust: `fn expand(source: &str) -> String {
  let mut out = String::new();
  out.push_str(source);
  out.push_str("\\n");
  let size = ut_scalar_length(source);
  let mut digits = vec![0; (size * 40 + 128) as usize];
  let mut start = 0;
  let mut count = 0;
  while start < size {
    if ut_scalar_compare(&ut_scalar_at(source, start), " ") <= 0 {
      start += 1;
    } else {
      if count > 0 {
        out.push_str("  ");
      }
      count += 1;
      let mut stop = start;
      while stop < size && ut_scalar_compare(&ut_scalar_at(source, stop), " ") > 0 {
        stop += 1;
      }
      let mut scale = 0;
      let mut point = 0;
      let mut power = 0;
      let mut expSign = 1;
      let mut length = 0;
      let mut sign = 0;
      let mut pos = start;
      let mut reading = 1;
      while pos < stop && reading == 1 {
        let ch = ut_scalar_at(source, pos);
        if ut_scalar_compare(&ch, ",") == 0 {
          pos += 1;
        } else {
          if ut_scalar_compare(&ch, ".") == 0 {
            point = 1;
            pos += 1;
          } else {
            if ut_scalar_compare(&ch, "-") == 0 || ut_scalar_compare(&ch, "+") == 0 {
              if ut_scalar_compare(&ch, "-") == 0 {
                sign = -1;
              } else {
                sign = 1;
              }
              pos += 1;
            } else {
              let mut d = 0;
              while d < 10 && ut_scalar_compare(&ch, &ut_scalar_at("0123456789", d)) != 0 {
                d += 1;
              }
              if d == 10 {
                reading = 0;
              } else {
                digits[(length) as usize] = d;
                length += 1;
                scale += point;
                pos += 1;
              }
            }
          }
        }
      }
      if pos + 1 < stop {
        let marker = ut_scalar_at(source, pos);
        let following = ut_scalar_at(source, pos + 1);
        if (ut_scalar_compare(&marker, "e") == 0 || ut_scalar_compare(&marker, "E") == 0) && ut_scalar_compare(&following, "9") <= 0 {
          pos += 1;
          if ut_scalar_compare(&following, "-") == 0 {
            expSign = -1;
            pos += 1;
          }
          if ut_scalar_compare(&following, "+") == 0 {
            pos += 1;
          }
          let mut scanning = 1;
          while pos < stop && scanning == 1 {
            let item = ut_scalar_at(source, pos);
            let mut index = 0;
            while index < 10 && ut_scalar_compare(&item, &ut_scalar_at("0123456789", index)) != 0 {
              index += 1;
            }
            if index < 10 {
              power = power * 10 + index;
              pos += 1;
            } else {
              scanning = 0;
            }
          }
        }
      }
      scale -= expSign * power;
      let mut left = 0;
      while left * 2 < length {
        let right = length - 1 - left;
        let swap = digits[(right) as usize];
        digits[(right) as usize] = digits[(left) as usize];
        digits[(left) as usize] = swap;
        left += 1;
      }
      while length > 1 && digits[(length - 1) as usize] == 0 {
        length -= 1;
      }
      if sign == -1 {
        out.push_str("-");
      }
      let mut suffix = String::new();
      while pos < stop {
        let letter = ut_scalar_at(source, pos);
        let mut code = 0;
        while code < 26 && ut_scalar_compare(&letter, &ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", code)) != 0 {
          code += 1;
        }
        if code < 26 {
          suffix += &ut_scalar_at("abcdefghijklmnopqrstuvwxyz", code);
        } else {
          suffix += &letter;
        }
        pos += 1;
      }
      let width = ut_scalar_length(&suffix);
      let mut factor = 1;
      let mut step = 0;
      let mut times = 1;
      let mut unit = 0;
      if width > 0 {
        let first = ut_scalar_at(&suffix, 0);
        let prefix = ut_scalar_slice(&suffix, 0, 2);
        if ut_scalar_compare(&first, "!") == 0 {
          step = width;
          factor = 0;
          while length > 0 {
            length -= 1;
            factor = factor * 10 + digits[(length) as usize];
          }
          length = 1;
          digits[(0) as usize] = 1;
          times = 0;
        }
        if ut_scalar_compare(&prefix, "pa") == 0 {
          factor = 2;
        }
        if ut_scalar_compare(&prefix, "sc") == 0 {
          factor = 20;
        }
        if ut_scalar_compare(&prefix, "do") == 0 {
          factor = 12;
        }
        if ut_scalar_compare(&prefix, "gr") == 0 {
          factor = 144;
          if width >= 7 {
            factor = 1728;
          }
        }
        if ut_scalar_compare(&prefix, "go") == 0 {
          scale -= 100;
        }
        if step == 0 && factor == 1 && ut_scalar_compare(&prefix, "go") != 0 {
          while unit < width {
            let symbol = ut_scalar_at(&suffix, unit);
            let mut level = 0;
            while level < 12 && ut_scalar_compare(&symbol, &ut_scalar_at("kmgtpezyxwvu", level)) != 0 {
              level += 1;
            }
            unit += 1;
            if unit < width && ut_scalar_compare(&ut_scalar_at(&suffix, unit), "i") == 0 {
              if factor == 1 {
                times = 0;
                factor = 1024;
              }
              times += level + 1;
              unit += 1;
            } else {
              scale -= 3 * (level + 1);
            }
          }
        }
      }
      while times > 0 || (step > 0 && factor > 1) {
        let mut carry = 0;
        for k in 0..length {
          let product = digits[(k) as usize] * factor + carry;
          digits[(k) as usize] = product % 10;
          carry = product / 10;
        }
        while carry > 0 {
          digits[(length) as usize] = carry % 10;
          length += 1;
          carry = carry / 10;
        }
        if step > 0 {
          factor -= step;
        } else {
          times -= 1;
        }
      }
      if length == 1 && digits[(0) as usize] == 0 {
        scale = 0;
      }
      let mut low = 0;
      while low < scale && low < length && digits[(low) as usize] == 0 {
        low += 1;
      }
      let mut cursor = length - 1;
      if cursor < scale {
        cursor = scale;
      }
      while cursor >= low || cursor >= scale {
        if cursor == scale - 1 {
          out.push_str(".");
        }
        let mut shown = 0;
        if cursor >= 0 && cursor < length {
          shown = digits[(cursor) as usize];
        }
        out = format!("{}{}", out, shown);
        if cursor > scale && (cursor - scale) % 3 == 0 {
          out.push_str(",");
        }
        cursor -= 1;
      }
      start = stop;
    }
  }
  return out;
}`,
});
export const expandSuffixes = [task];
