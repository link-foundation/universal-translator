import { utf8Encoder } from './utf8.mjs';

// The input is the UTF-8 body of a JSON string without surrounding quotes.
// FF is never a UTF-8 byte, so even an empty or NUL result is unambiguous.
const binary = (data) => ({ base64: Buffer.from(data).toString('base64') });
function example(input) {
  let output = [255];
  try {
    const text = JSON.parse(`"${input}"`);
    if (!/[\uD800-\uDFFF]/u.test(text)) {
      output = text;
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
  }
  return {
    files: { 'input.bin': binary(input) },
    written: { 'before.bin': binary(input), 'after.bin': binary(output) },
    stdout: '',
  };
}

const raw = String.raw;
export const unescapeText = {
  pageid: 20594,
  revision: 420908,
  runs: [
    'abc',
    'a☺c',
    raw`a\"c`,
    raw`\u0061\u0062\u0063`,
    raw`a\\c`,
    raw`a\u263Ac`,
    raw`a\\u263Ac`,
    raw`a\uD834\uDD1Ec`,
    raw`a\ud834\udd1ec`,
    raw`a\u263`,
    raw`a\u263Xc`,
    raw`a\uDD1Ec`,
    raw`a\uD834c`,
    raw`a\uD834\u263Ac`,
    '',
    raw`\\\"\/\b\f\n\r\t`,
    raw`\u0000\u001F\u007F\u0080\u07ff\u0800`,
    raw`\uD7FF\uD800\uDC00\uDBFF\uDFFF\ue000\uFFFF`,
    raw`💡\n🙂`,
    raw`\uD800\uD800`,
    raw`\uD800\n`,
    raw`\uD800`,
    raw`\uDC00`,
    raw`\x01`,
    'a"b',
    'a\nb',
    '\u0000',
    'b\\',
  ].map(example),
  javascript: `${utf8Encoder.javascript}

function unquote(bytes) {
  const keys = [34, 47, 92, 98, 102, 110, 114, 116];
  const values = [34, 47, 92, 8, 12, 10, 13, 9];
  const result = [];
  let i = 0;
  let high = 0;
  while (i < bytes.length) {
    const ch = bytes[i];
    i++;
    if (ch < 32 || ch === 34) return [255];
    if (ch !== 92) {
      if (high !== 0) return [255];
      result.push(ch);
    } else {
      if (i === bytes.length) return [255];
      const key = bytes[i];
      i++;
      if (key === 117) {
        if (i + 4 > bytes.length) return [255];
        let value = 0;
        for (let k = 0; k < 4; k++) {
          const code = bytes[i];
          let nibble = -1;
          if (code >= 48 && code <= 57) nibble = code - 48;
          if (code >= 65 && code <= 70) nibble = code - 55;
          if (code >= 97 && code <= 102) nibble = code - 87;
          if (nibble < 0) return [255];
          value = 16 * value + nibble;
          i++;
        }
        if (high > 0) {
          if (value < 56320 || value > 57343) return [255];
          value = 65536 + (high - 55296) * 1024 + value - 56320;
          high = 0;
        }
        if (value >= 55296 && value < 56320) {
          high = value;
        } else {
          if (value >= 56320 && value <= 57343) return [255];
          const encoded = encode(value);
          for (const octet of encoded) result.push(octet);
        }
      } else {
        if (high !== 0) return [255];
        let j = 0;
        while (j < 8 && keys[j] !== key) j++;
        if (j === 8) return [255];
        result.push(values[j]);
      }
    }
  }
  if (high !== 0) return [255];
  return result;
}

const input = readFileBytes("input.bin");
writeFileBytes("before.bin", input);
const output = unquote(input);
writeFileBytes("after.bin", output);`,
  python: `${utf8Encoder.python}

def unquote(data):
    out = []
    pos = 0
    size = len(data)
    while pos < size:
        b = data[pos]
        pos += 1
        if b == 34 or b < 32:
            return [255]
        if b == 92:
            if pos == size:
                return [255]
            b = data[pos]
            pos += 1
            if b == 117:
                scalar = 0
                needed = 1
                while needed > 0:
                    if pos + 4 > size:
                        return [255]
                    unit = 0
                    for i in range(4):
                        d = data[pos]
                        pos += 1
                        if d >= 97 and d <= 102:
                            d -= 32
                        if d >= 65 and d <= 70:
                            d -= 55
                        else:
                            if d < 48 or d > 57:
                                return [255]
                            d -= 48
                        unit = 16 * unit + d
                    needed = 0
                    if scalar > 0:
                        if unit < 56320 or unit >= 57344:
                            return [255]
                        scalar += unit - 56320
                    else:
                        scalar = unit
                        if unit >= 55296 and unit < 57344:
                            if unit >= 56320 or pos + 6 > size or data[pos] != 92 or data[pos + 1] != 117:
                                return [255]
                            pos += 2
                            scalar = (unit - 55296) * 1024 + 65536
                            needed = 1
                encoded = encode(scalar)
                for byte in encoded:
                    out.append(byte)
            else:
                letters = [98, 102, 110, 114, 116, 34, 47, 92]
                choices = [8, 12, 10, 13, 9, 34, 47, 92]
                index = 7
                while index >= 0 and letters[index] != b:
                    index -= 1
                if index < 0:
                    return [255]
                out.append(choices[index])
        else:
            out.append(b)
    return out

source = read_file_bytes("input.bin")
write_file_bytes("before.bin", source)
decoded = unquote(source)
write_file_bytes("after.bin", decoded)`,

  go: `${utf8Encoder.go}

func unquote(data []int) []int {
    keys := []int{92,34,47,98,102,110,114,116}
    mapping := []int{92,34,47,8,12,10,13,9}
    out := []int{}
    pending := 0
    i := 0
    for i < len(data) {
        b := data[i]
        i++
        if b < 32 || b == 34 {
            return []int{255}
        }
        if pending > 0 && b != 92 {
            return []int{255}
        }
        if b == 92 {
            if i >= len(data) {
                return []int{255}
            }
            key := data[i]
            i++
            if key != 117 {
                value := -1
                for j := 0; j < len(keys); j++ {
                    if key == keys[j] {
                        value = mapping[j]
                    }
                }
                if value < 0 || pending > 0 {
                    return []int{255}
                }
                out = append(out,value)
            } else {
                if len(data) - i < 4 {
                    return []int{255}
                }
                unit := 0
                for k := 0; k < 4; k++ {
                    digit := data[i] - 48
                    i++
                    if digit >= 49 && digit <= 54 {
                        digit -= 32
                    }
                    if digit >= 17 && digit <= 22 {
                        digit -= 7
                    } else {
                        if digit < 0 || digit > 9 {
                            return []int{255}
                        }
                    }
                    unit = 16 * unit + digit
                }
                if unit >= 56320 && unit < 57344 {
                    if pending == 0 {
                        return []int{255}
                    }
                    unit = pending + unit - 56320
                    pending = 0
                }
                if pending > 0 {
                    return []int{255}
                }
                if unit >= 55296 && unit < 56320 {
                    pending = 65536 + 1024 * (unit - 55296)
                } else {
                    block := encode(unit)
                    for n := 0; n < len(block); n++ {
                        out = append(out,block[n])
                    }
                }
            }
        } else {
            out = append(out,b)
        }
    }
    if pending > 0 {
        return []int{255}
    }
    return out
}

func main() {
    input := utReadFileBytes("input.bin")
    utWriteFileBytes("before.bin",input)
    result := unquote(input)
    utWriteFileBytes("after.bin",result)
}`,
  rust: `${utf8Encoder.rust}

fn unquote(bytes: Vec<i64>) -> Vec<i64> {
    let mut out: Vec<i64> = vec![];
    let mut cursor = 0;
    let size = bytes.len() as i64;
    let mut lead = 0;
    let symbols = vec![34,47,92,98,102,110,114,116];
    let replacements = vec![34,47,92,8,12,10,13,9];
    while cursor < size {
        let c = bytes[cursor as usize];
        cursor += 1;
        if c < 32 || c == 34 {
            return vec![255];
        }
        if c == 92 {
            if cursor >= size {
                return vec![255];
            }
            let esc = bytes[cursor as usize];
            cursor += 1;
            if esc == 117 {
                if cursor + 4 > size {
                    return vec![255];
                }
                let mut value = 0;
                let end = cursor + 4;
                while cursor < end {
                    let v = bytes[cursor as usize];
                    cursor += 1;
                    value *= 16;
                    if v >= 48 && v <= 57 {
                        value += v - 48;
                    } else if v >= 65 && v <= 70 {
                        value += v - 55;
                    } else if v >= 97 && v <= 102 {
                        value += v - 87;
                    } else {
                        return vec![255];
                    }
                }
                if lead != 0 {
                    if value < 56320 || value >= 57344 {
                        return vec![255];
                    }
                    value = 65536 + (lead - 55296) * 1024 + (value - 56320);
                    lead = 0;
                }
                if value >= 55296 && value <= 56319 {
                    lead = value;
                } else {
                    let encoded = encode(value);
                    if encoded.len() == 0 {
                        return vec![255];
                    }
                    for octet in encoded {
                        out.push(octet);
                    }
                }
            } else {
                let mut index = 0;
                while index < 8 && symbols[index as usize] != esc {
                    index += 1;
                }
                if lead != 0 || index == 8 {
                    return vec![255];
                }
                out.push(replacements[index as usize]);
            }
        } else {
            if lead != 0 {
                return vec![255];
            }
            out.push(c);
        }
    }
    if lead != 0 {
        return vec![255];
    }
    return out;
}

fn main() {
    let data = read_file_bytes("input.bin");
    write_file_bytes("before.bin", &data);
    let output = unquote(data);
    write_file_bytes("after.bin", &output);
}`,
};
