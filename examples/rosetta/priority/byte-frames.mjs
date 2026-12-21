// Packets include the delimiter. A nonzero marker swaps the code for that
// distance with zero and leaves all non-marker payload bytes unchanged.
const block = Array.from({ length: 254 }, (_, i) => i + 1);
const pairs = [
  [[], 0, [1, 0]],
  [[0], 0, [1, 1, 0]],
  [[0, 0], 0, [1, 1, 1, 0]],
  [[11, 22, 0, 33], 0, [3, 11, 22, 2, 33, 0]],
  [[1, 2, 3], 0, [4, 1, 2, 3, 0]],
  [[255, 0, 0], 0, [2, 255, 1, 1, 0]],
  [block.slice(1), 0, [254, ...block.slice(1), 0]],
  [block, 0, [255, ...block, 0]],
  [[...block, 255], 0, [255, ...block, 2, 255, 0]],
  [[...block, 0], 0, [255, ...block, 1, 1, 0]],
  [[0, 2, 1, 0], 2, [0, 0, 3, 1, 0, 2]],
  [[0, 1, 255, 255], 255, [3, 0, 1, 1, 1, 255]],
  [[1], 1, [0, 0, 1]],
];
const invalid = [
  [[3, 12, 0], 0],
  [[0], 0],
  [[2, 0, 0], 0],
  [[1, 4, 0], 0],
  [[1, 9], 0],
  [[2, 1, 1], 1],
];
const inputs = [
  ...pairs.map(([b, m]) => [b, m]),
  ...pairs.map(([, m, p]) => [p, m]),
  ...invalid,
];
export const byteFrames = {
  pageid: 20085,
  revision: 414127,
  inputs,
  name: ['encode', 'decode'],
  callees: inputs.map((_, i) => (i < pairs.length ? 'encode' : 'decode')),
  expected: [
    ...pairs.map(([, , p]) => p.join(' ')),
    ...pairs.map(([b]) => b.join(' ')),
    ...invalid.map(() => 'error'),
  ],
  javascript: `function encode(data, mark) {
  let out = "";
  const n = data.length;
  let start = 0;
  while (start <= n) {
    let end = start;
    while (end < n && end - start < 254 && data[end] !== mark) {
      end += 1;
    }
    const width = end - start + 1;
    let code = width;
    if (width === mark) {
      code = 0;
    }
    out = \`\${out}\${code} \`;
    while (start < end) {
      const value = data[start];
      out = \`\${out}\${value} \`;
      start += 1;
    }
    if (width < 255 || end === n) {
      start += 1;
    }
  }
  return \`\${out}\${mark}\`;
}

function decode(packet, mark) {
  const end = packet.length - 1;
  if (end < 1 || packet[end] !== mark) {
    return "error";
  }
  let text = "";
  let space = "";
  let pos = 0;
  while (pos < end) {
    let code = packet[pos];
    if (code === mark) {
      return "error";
    }
    if (code === 0) {
      code = mark;
    }
    const next = pos + code;
    if (next > end) {
      return "error";
    }
    pos += 1;
    while (pos < next) {
      const value = packet[pos];
      if (value === mark) {
        return "error";
      }
      text = \`\${text}\${space}\${value}\`;
      space = " ";
      pos += 1;
    }
    if (code < 255 && pos < end) {
      text = \`\${text}\${space}\${mark}\`;
      space = " ";
    }
  }
  return text;
}`,
  python: `def encode(data, mark):
    size = len(data)
    result = ""
    payload = ""
    length = 1
    for i in range(size):
        b = data[i]
        if b == mark:
            code = length
            if code == mark:
                code = 0
            result = f"{result}{code} {payload}"
            payload = ""
            length = 1
        else:
            payload = f"{payload}{b} "
            length += 1
            if length == 255 and i + 1 < size:
                head = 255
                if mark == 255:
                    head = 0
                result = f"{result}{head} {payload}"
                payload = ""
                length = 1
    if length == mark:
        length = 0
    return f"{result}{length} {payload}{mark}"

def decode(packet, mark):
    size = len(packet)
    if size < 2 or packet[size - 1] != mark:
        return "error"
    out = ""
    sep = ""
    expected = 0
    previous = 255
    for i in range(size - 1):
        byte = packet[i]
        if byte == mark:
            return "error"
        if i == expected:
            if previous < 255:
                out = f"{out}{sep}{mark}"
                sep = " "
            if byte == 0:
                byte = mark
            previous = byte
            expected += byte
        else:
            out = f"{out}{sep}{byte}"
            sep = " "
    if expected != size - 1:
        return "error"
    return out`,
  go: `func encode(data []int, mark int) string {
    out := ""
    n := len(data)
    i := 0
    for i <= n {
        width := 1
        body := ""
        for i < n && data[i] != mark && width < 255 {
            b := data[i]
            body = fmt.Sprintf("%v%v ", body, b)
            i++
            width++
        }
        code := width
        if width == mark {
            code = 0
        }
        out = fmt.Sprintf("%v%v %v", out, code, body)
        if i == n || width != 255 {
            i++
        }
    }
    return fmt.Sprintf("%v%v", out, mark)
}

func decode(packet []int, mark int) string {
    n := len(packet)
    if n < 2 || packet[n - 1] != mark {
        return "error"
    }
    out := ""
    sep := ""
    index := 0
    for index < n - 1 {
        count := packet[index]
        if count == mark {
            return "error"
        }
        if count == 0 {
            count = mark
        }
        if index + count >= n {
            return "error"
        }
        for j := 1; j < count; j++ {
            b := packet[index + j]
            if b == mark {
                return "error"
            }
            out = fmt.Sprintf("%v%v%v", out, sep, b)
            sep = " "
        }
        index += count
        if count != 255 && index < n - 1 {
            out = fmt.Sprintf("%v%v%v", out, sep, mark)
            sep = " "
        }
    }
    return out
}`,
  rust: `fn encode(data: Vec<i64>, mark: i64) -> String {
    let size = data.len() as i64;
    let mut out = String::new();
    let mut head = 0;
    while head <= size {
        let mut length = 0;
        while length < 254 && head + length < size && data[(head + length) as usize] != mark {
            length += 1;
        }
        let mut code = length + 1;
        if code == mark {
            code = 0;
        }
        out = format!("{}{} ", out, code);
        for j in 0..length {
            let item = data[(head + j) as usize];
            out = format!("{}{} ", out, item);
        }
        head += length;
        if length < 254 || head == size {
            head += 1;
        }
    }
    return format!("{}{}", out, mark);
}

fn decode(packet: Vec<i64>, mark: i64) -> String {
    let n = packet.len() as i64;
    if n < 2 || packet[(n - 1) as usize] != mark {
        return String::from("error");
    }
    let mut left = 0;
    let mut insert = 0;
    let mut out = String::new();
    let mut sep = String::new();
    for pos in 0..n - 1 {
        let mut value = packet[pos as usize];
        if value == mark {
            return String::from("error");
        }
        if left == 0 {
            if insert == 1 {
                out = format!("{}{}{}", out, sep, mark);
                sep = String::from(" ");
            }
            if value == 0 {
                value = mark;
            }
            left = value - 1;
            insert = 1;
            if value == 255 {
                insert = 0;
            }
        } else {
            out = format!("{}{}{}", out, sep, value);
            sep = String::from(" ");
            left -= 1;
        }
    }
    if left != 0 {
        return String::from("error");
    }
    return out;
}`,
};
