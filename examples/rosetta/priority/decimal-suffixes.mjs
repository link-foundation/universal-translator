import { withText } from './strings.mjs';
// With no requested precision, keep every significant fractional
// digit. For explicit precision round half up on the magnitude.
// Include all fixed input cases and boundary probes for both bases.
const inputs = [
  ['87,654,321', -1, 10],
  ['-998,877,665,544,332,211,000', 3, 10],
  ['+112,233', 0, 10],
  ['16,777,216', 1, 10],
  ['456,789,100,000,000', 2, 10],
  ['456,789,100,000,000', 5, 2],
  ['456,789,100,000.000e+00', 0, 10],
  ['+16777216', -1, 2],
  ['1.2e101', -1, 10],
  ['-123.7e-01', -1, 10],
  ['0', 2, 10],
  ['1023.5', 0, 2],
  ['1024', 2, 2],
  ['1000', -1, 10],
  ['0.00005', 4, 10],
  ['9.999', 2, 10],
  ['1e36', 3, 10],
  [String(2n ** 120n), -1, 2],
  ['12345', -1, 2],
];
export function parseDecimal(text) {
  const [, sign, whole, frac = '', exp = '0', tail] = text
    .replaceAll(',', '')
    .match(/^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?(.*)$/iu);
  return {
    sign,
    mantissa: BigInt(whole + frac),
    scale: frac.length - Number(exp),
    tail,
  };
}
export function render(n, scale) {
  const text = String(n).padStart(scale + 1, '0');
  if (scale <= 0) {
    return n === 0n ? '0' : text + '0'.repeat(-scale);
  }
  return `${text.slice(0, -scale)}.${text.slice(-scale)}`;
}
function expected([text, places, base]) {
  const { sign, mantissa, scale } = parseDecimal(text);
  let num = mantissa * 10n ** BigInt(Math.max(-scale, 0));
  let den = 10n ** BigInt(Math.max(scale, 0));
  const step = base === 10 ? 1000n : 1024n;
  let suffix = '';
  if (base === 10 && num >= den * 10n ** 100n) {
    den *= 10n ** 100n;
    suffix = 'googol';
  } else {
    for (const code of 'KMGTPEZYXWVU') {
      if (num < den * step) {
        break;
      }
      den *= step;
      suffix = code + (base === 2 ? 'i' : '');
    }
  }
  let count = places;
  if (count < 0) {
    count = 0;
    while (num % den !== 0n) {
      num *= 10n;
      count++;
    }
  } else {
    num *= 10n ** BigInt(count);
  }
  const amount = render((2n * num + den) / (2n * den), count);
  return `${text} places=${places < 0 ? 'all' : places} ${
    base === 10 ? 'metric' : 'binary'
  } ${sign}${amount}${suffix}`;
}
// Divide by 1024 exactly using 5^10 and a decimal scale shift.
// Little-endian decimal limbs allow a carry across the decimal point.
const task = withText({
  pageid: 12132,
  revision: 417658,
  inputs,
  expected: inputs.map(expected),
  name: `suffix`,
  javascript: `function suffix(source, places, base) {
  let out = "";
  out += source;
  out += " places=";
  if (places < 0) {
    out += "all";
  } else {
    out = \`\${out}\${places}\`;
  }
  if (base === 10) {
    out += " metric ";
  } else {
    out += " binary ";
  }
  const stop = ut_scalar_length(source);
  const start = 0;
  const digits = new Array(stop + 132).fill(0);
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
  if (sign === 1) {
    out += "+";
  }
  let level = 0;
  if (length === 1 && digits[0] === 0) {
    scale = 0;
  }
  if (base === 10 && length - scale > 100) {
    scale += 100;
    level = 13;
  } else {
    let active = 1;
    while (active === 1 && level < 12) {
      let head = 0;
      if (length - scale >= 4) {
        let p = length - 1;
        while (p >= scale && head < 1024) {
          head = head * 10;
          if (p >= 0) {
            head += digits[p];
          }
          p -= 1;
        }
      }
      if (base === 10 && head >= 1000) {
        scale += 3;
        level += 1;
      } else {
        if (base === 2 && head >= 1024) {
          level += 1;
          scale += 10;
          const factor = 9765625;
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
        } else {
          active = 0;
        }
      }
    }
  }
  let low = 0;
  if (places < 0) {
    while (low < scale && low < length && digits[low] === 0) {
      low += 1;
    }
  } else {
    low = scale - places;
    if (low > 0 && low <= length && digits[low - 1] >= 5) {
      let index = low;
      while (index < length && digits[index] === 9) {
        digits[index] = 0;
        index += 1;
      }
      if (index === length) {
        length += 1;
        digits[index] = 0;
      }
      digits[index] += 1;
    }
  }
  let cursor = length - 1;
  if (cursor < scale) {
    cursor = scale;
  }
  while (cursor >= low || cursor >= scale) {
    if (cursor === scale - 1) {
      out += ".";
    }
    let number = 0;
    if (cursor >= 0 && cursor < length) {
      number = digits[cursor];
    }
    out = \`\${out}\${number}\`;
    cursor -= 1;
  }
  if (level === 13) {
    out += "googol";
  } else {
    if (level > 0) {
      out += ut_scalar_at("KMGTPEZYXWVU", level - 1);
      if (base === 2) {
        out += "i";
      }
    }
  }
  return out;
}`,
  python: `def suffix(source, places, base):
    out = ""
    out += source
    out += " places="
    if places < 0:
        out += "all"
    else:
        out = f"{out}{places}"
    if base == 10:
        out += " metric "
    else:
        out += " binary "
    stop = ut_scalar_length(source)
    start = 0
    digits = [0] * (stop + 132)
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
    if sign == 1:
        out += "+"
    level = 0
    if length == 1 and digits[0] == 0:
        scale = 0
    if base == 10 and length - scale > 100:
        scale += 100
        level = 13
    else:
        active = 1
        while active == 1 and level < 12:
            head = 0
            if length - scale >= 4:
                p = length - 1
                while p >= scale and head < 1024:
                    head = head * 10
                    if p >= 0:
                        head += digits[p]
                    p -= 1
            if base == 10 and head >= 1000:
                scale += 3
                level += 1
            else:
                if base == 2 and head >= 1024:
                    level += 1
                    scale += 10
                    factor = 9765625
                    carry = 0
                    for k in range(0, length):
                        product = digits[k] * factor + carry
                        digits[k] = product % 10
                        carry = product // 10
                    while carry > 0:
                        digits[length] = carry % 10
                        length += 1
                        carry = carry // 10
                else:
                    active = 0
    low = 0
    if places < 0:
        while low < scale and low < length and digits[low] == 0:
            low += 1
    else:
        low = scale - places
        if low > 0 and low <= length and digits[low - 1] >= 5:
            index = low
            while index < length and digits[index] == 9:
                digits[index] = 0
                index += 1
            if index == length:
                length += 1
                digits[index] = 0
            digits[index] += 1
    cursor = length - 1
    if cursor < scale:
        cursor = scale
    while cursor >= low or cursor >= scale:
        if cursor == scale - 1:
            out += "."
        number = 0
        if cursor >= 0 and cursor < length:
            number = digits[cursor]
        out = f"{out}{number}"
        cursor -= 1
    if level == 13:
        out += "googol"
    else:
        if level > 0:
            out += ut_scalar_at("KMGTPEZYXWVU", level - 1)
            if base == 2:
                out += "i"
    return out`,
  go: `func suffix(source string, places int, base int) string {
  out := ""
  out += source
  out += " places="
  if places < 0 {
    out += "all"
  } else {
    out = fmt.Sprintf("%v%v", out, places)
  }
  if base == 10 {
    out += " metric "
  } else {
    out += " binary "
  }
  stop := ut_scalar_length(source)
  start := 0
  digits := make([]int, stop + 132)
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
  if sign == 1 {
    out += "+"
  }
  level := 0
  if length == 1 && digits[0] == 0 {
    scale = 0
  }
  if base == 10 && length - scale > 100 {
    scale += 100
    level = 13
  } else {
    active := 1
    for active == 1 && level < 12 {
      head := 0
      if length - scale >= 4 {
        p := length - 1
        for p >= scale && head < 1024 {
          head = head * 10
          if p >= 0 {
            head += digits[p]
          }
          p -= 1
        }
      }
      if base == 10 && head >= 1000 {
        scale += 3
        level += 1
      } else {
        if base == 2 && head >= 1024 {
          level += 1
          scale += 10
          factor := 9765625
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
        } else {
          active = 0
        }
      }
    }
  }
  low := 0
  if places < 0 {
    for low < scale && low < length && digits[low] == 0 {
      low += 1
    }
  } else {
    low = scale - places
    if low > 0 && low <= length && digits[low - 1] >= 5 {
      index := low
      for index < length && digits[index] == 9 {
        digits[index] = 0
        index += 1
      }
      if index == length {
        length += 1
        digits[index] = 0
      }
      digits[index] += 1
    }
  }
  cursor := length - 1
  if cursor < scale {
    cursor = scale
  }
  for cursor >= low || cursor >= scale {
    if cursor == scale - 1 {
      out += "."
    }
    number := 0
    if cursor >= 0 && cursor < length {
      number = digits[cursor]
    }
    out = fmt.Sprintf("%v%v", out, number)
    cursor -= 1
  }
  if level == 13 {
    out += "googol"
  } else {
    if level > 0 {
      out += ut_scalar_at("KMGTPEZYXWVU", level - 1)
      if base == 2 {
        out += "i"
      }
    }
  }
  return out
}`,
  rust: `fn suffix(source: &str, places: i64, base: i64) -> String {
  let mut out = String::new();
  out.push_str(source);
  out.push_str(" places=");
  if places < 0 {
    out.push_str("all");
  } else {
    out = format!("{}{}", out, places);
  }
  if base == 10 {
    out.push_str(" metric ");
  } else {
    out.push_str(" binary ");
  }
  let stop = ut_scalar_length(source);
  let start = 0;
  let mut digits = vec![0; (stop + 132) as usize];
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
  if sign == 1 {
    out.push_str("+");
  }
  let mut level = 0;
  if length == 1 && digits[(0) as usize] == 0 {
    scale = 0;
  }
  if base == 10 && length - scale > 100 {
    scale += 100;
    level = 13;
  } else {
    let mut active = 1;
    while active == 1 && level < 12 {
      let mut head = 0;
      if length - scale >= 4 {
        let mut p = length - 1;
        while p >= scale && head < 1024 {
          head = head * 10;
          if p >= 0 {
            head += digits[(p) as usize];
          }
          p -= 1;
        }
      }
      if base == 10 && head >= 1000 {
        scale += 3;
        level += 1;
      } else {
        if base == 2 && head >= 1024 {
          level += 1;
          scale += 10;
          let factor = 9765625;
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
        } else {
          active = 0;
        }
      }
    }
  }
  let mut low = 0;
  if places < 0 {
    while low < scale && low < length && digits[(low) as usize] == 0 {
      low += 1;
    }
  } else {
    low = scale - places;
    if low > 0 && low <= length && digits[(low - 1) as usize] >= 5 {
      let mut index = low;
      while index < length && digits[(index) as usize] == 9 {
        digits[(index) as usize] = 0;
        index += 1;
      }
      if index == length {
        length += 1;
        digits[(index) as usize] = 0;
      }
      digits[(index) as usize] += 1;
    }
  }
  let mut cursor = length - 1;
  if cursor < scale {
    cursor = scale;
  }
  while cursor >= low || cursor >= scale {
    if cursor == scale - 1 {
      out.push_str(".");
    }
    let mut number = 0;
    if cursor >= 0 && cursor < length {
      number = digits[(cursor) as usize];
    }
    out = format!("{}{}", out, number);
    cursor -= 1;
  }
  if level == 13 {
    out.push_str("googol");
  } else {
    if level > 0 {
      out.push_str(&ut_scalar_at("KMGTPEZYXWVU", level - 1));
      if base == 2 {
        out.push_str("i");
      }
    }
  }
  return out;
}`,
});
export const decimalSuffixes = [task];
