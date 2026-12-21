import { TextDecoder } from 'node:util';

// The two directions get separate inputs. UTF-32BE gives the observer
// an unambiguous single character, even for NUL and the byte order mark.
const binary = (bytes) => ({ base64: Buffer.from(bytes).toString('base64') });
function scalar(n) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return binary(bytes);
}
function example(n, bytes) {
  const valid = n <= 0x10ffff && (n < 0xd800 || n > 0xdfff);
  const encoded = valid ? Buffer.from(String.fromCodePoint(n)) : [];
  const input = bytes ?? encoded;
  let decoded = binary([]);
  try {
    const text = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: true,
    }).decode(Buffer.from(input));
    if ([...text].length === 1) {
      decoded = scalar(text.codePointAt(0));
    }
  } catch (error) {
    if (!(error instanceof TypeError)) {
      throw error;
    }
  }
  return {
    files: { 'point.bin': scalar(n), 'sequence.bin': binary(input) },
    written: { 'encoded.bin': binary(encoded), 'decoded.bin': decoded },
    stdout: '',
  };
}

export const utf8Encoder = {
  javascript: `function encode(n) {
  let size = 1;
  if (n > 127) size = 2;
  if (n > 2047) size = 3;
  if (n > 65535) size = 4;
  if (n > 1114111 || (n >= 55296 && n <= 57343)) size = 0;
  const bytes = new Array(size).fill(0);
  const markers = [0, 0, 192, 224, 240];
  let rest = n;
  for (let i = size - 1; i > 0; i--) {
    bytes[i] = 128 + rest % 64;
    rest = Math.floor(rest / 64);
  }
  if (size > 0) bytes[0] = markers[size] + rest;
  return bytes;
}`,
  python: `def encode(n):
    data = []
    if n > 1114111 or (n >= 55296 and n < 57344):
        return data
    if n < 128:
        data.append(n)
    else:
        if n < 2048:
            data.append(192 + n // 64)
        else:
            if n < 65536:
                data.append(224 + n // 4096)
            else:
                data.append(240 + n // 262144)
                data.append(128 + n // 4096 % 64)
            data.append(128 + n // 64 % 64)
        data.append(128 + n % 64)
    return data`,
  go: `func encode(n int) []int {
    result := []int{}
    if n > 1114111 || (n >= 55296 && n <= 57343) {
        return result
    }
    if n < 128 {
        result = append(result, n)
        return result
    }
    base := 192
    power := 64
    if n >= 2048 {
        base = 224
        power = 4096
    }
    if n >= 65536 {
        base = 240
        power = 262144
    }
    result = append(result, base + n / power)
    for power > 1 {
        power = power / 64
        result = append(result, 128 + n / power % 64)
    }
    return result
}`,
  rust: `fn encode(n: i64) -> Vec<i64> {
    let mut result: Vec<i64> = vec![];
    if n > 1114111 || (n >= 55296 && n <= 57343) {
        return result;
    }
    if n < 128 {
        result.push(n);
    } else {
        if n >= 65536 {
            result.push(240 + n / 262144);
            result.push(128 + n / 4096 % 64);
        } else if n >= 2048 {
            result.push(224 + n / 4096);
        } else {
            result.push(192 + n / 64);
        }
        if n >= 2048 {
            result.push(128 + n / 64 % 64);
        }
        result.push(128 + n % 64);
    }
    result
}`,
};

export const utf8 = {
  pageid: 11603,
  revision: 418551,
  runs: [
    ...[...'AöЖ€𝄞'].map((ch) => example(ch.codePointAt(0))),
    ...[
      0, 0x7f, 0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xfeff, 0xffff, 0x10000,
      0x10ffff,
    ].map((n) => example(n)),
    example(0xd800, [0xed, 0xa0, 0x80]),
    example(0xdfff, [0xed, 0xbf, 0xbf]),
    example(0x110000, [0xf4, 0x90, 0x80, 0x80]),
    example(0xffffffff, []),
    ...[
      [0x80],
      [0xc0, 0xaf],
      [0xe0, 0x80, 0xaf],
      [0xf0, 0x80, 0x80, 0xaf],
      [0xe2, 0x82],
      [0xc2, 0x40],
      [0x41, 0x42],
      [0xff],
      [0xf8, 0x80, 0x80, 0x80, 0x80],
    ].map((bytes) => example(0x41, bytes)),
  ],
  javascript: `${utf8Encoder.javascript}

function decode(bytes) {
  const size = bytes.length;
  if (size < 1 || size > 4) return -1;
  const minimum = [0, 0, 128, 2048, 65536];
  const prefix = [0, 0, 192, 224, 240];
  const limit = [0, 128, 224, 240, 245];
  if (bytes[0] < prefix[size] || bytes[0] >= limit[size]) return -1;
  let n = bytes[0] - prefix[size];
  for (let i = 1; i < size; i++) {
    if (bytes[i] < 128 || bytes[i] > 191) return -1;
    n = 64 * n + bytes[i] - 128;
  }
  if (n < minimum[size] || n > 1114111 || (n >= 55296 && n <= 57343)) return -1;
  return n;
}

const input = readFileBytes("point.bin");
let point = 0;
for (const value of input) point = point * 256 + value;
const encoded = encode(point);
writeFileBytes("encoded.bin", encoded);
const sequence = readFileBytes("sequence.bin");
let decoded = decode(sequence);
const out = [];
if (decoded >= 0) {
  let place = 16777216;
  while (place > 0) {
    out.push(Math.floor(decoded / place));
    decoded = decoded % place;
    place = Math.floor(place / 256);
  }
}
writeFileBytes("decoded.bin", out);`,
  python: `${utf8Encoder.python}

def decode(data):
    if len(data) == 0:
        return -1
    head = data[0]
    value = head
    width = 1
    if head >= 240 and head <= 244:
        value = head - 240
        width = 4
    elif head >= 224 and head < 240:
        value = head - 224
        width = 3
    elif head >= 194 and head < 224:
        value = head - 192
        width = 2
    elif head > 127:
        return -1
    if len(data) != width:
        return -1
    for i in range(1, width):
        b = data[i]
        if b < 128 or b >= 192:
            return -1
        value = value * 64 + b - 128
    if (width == 3 and value < 2048) or (width == 4 and value < 65536):
        return -1
    if value > 1114111 or (value >= 55296 and value <= 57343):
        return -1
    return value

point = 0
for octet in read_file_bytes("point.bin"):
    point = point * 256 + octet
encoded = encode(point)
write_file_bytes("encoded.bin", encoded)
source = read_file_bytes("sequence.bin")
decoded = decode(source)
out = []
if decoded >= 0:
    out.append(decoded // 16777216)
    out.append(decoded // 65536 % 256)
    out.append(decoded // 256 % 256)
    out.append(decoded % 256)
write_file_bytes("decoded.bin", out)`,
  go: `${utf8Encoder.go}

func decode(input []int) int {
    size := len(input)
    if size < 1 || size > 4 {
        return -1
    }
    first := []int{0, 194, 224, 240}
    last := []int{127, 223, 239, 244}
    if input[0] < first[size - 1] || input[0] > last[size - 1] {
        return -1
    }
    modulus := []int{128, 32, 16, 8}
    n := input[0] % modulus[size - 1]
    for i := 1; i < size; i++ {
        if input[i] / 64 != 2 {
            return -1
        }
        n = n * 64 + input[i] % 64
    }
    minimum := []int{0, 128, 2048, 65536}
    if n < minimum[size - 1] || n > 1114111 || (n >= 55296 && n <= 57343) {
        return -1
    }
    return n
}

func main() {
    input := utReadFileBytes("point.bin")
    point := 0
    for i := 0; i < len(input); i++ {
        point = point * 256 + input[i]
    }
    encoded := encode(point)
    utWriteFileBytes("encoded.bin", encoded)
    sequence := utReadFileBytes("sequence.bin")
    n := decode(sequence)
    output := []int{}
    if n >= 0 {
        place := 16777216
        for place > 0 {
            output = append(output, n / place % 256)
            place = place / 256
        }
    }
    utWriteFileBytes("decoded.bin", output)
}`,
  rust: `${utf8Encoder.rust}

fn decode(data: Vec<i64>) -> i64 {
    let length = data.len() as i64;
    if length == 0 || length > 4 {
        return -1;
    }
    let lower = vec![0, 192, 224, 240];
    let upper = vec![128, 224, 240, 245];
    let mut point = data[0] - lower[(length - 1) as usize];
    if point < 0 || data[0] >= upper[(length - 1) as usize] {
        return -1;
    }
    for i in 1..length {
        let byte = data[i as usize];
        if byte < 128 || byte >= 192 {
            return -1;
        }
        point = 64 * point + byte - 128;
    }
    let shortest = vec![0, 128, 2048, 65536];
    if point < shortest[(length - 1) as usize] || point > 1114111 {
        return -1;
    }
    if point >= 55296 && point <= 57343 {
        return -1;
    }
    point
}

fn main() {
    let input = read_file_bytes("point.bin");
    let mut n = 0;
    for byte in input {
        n = 256 * n + byte;
    }
    let encoded = encode(n);
    write_file_bytes("encoded.bin", &encoded);
    let bytes = read_file_bytes("sequence.bin");
    let point = decode(bytes);
    let mut result: Vec<i64> = vec![];
    if point >= 0 {
        for power in vec![16777216, 65536, 256, 1] {
            result.push(point / power % 256);
        }
    }
    write_file_bytes("decoded.bin", &result);
}`,
};
