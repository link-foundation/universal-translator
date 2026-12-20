// Read and write right-aligned unsigned words, most significant bit first.
// A short last word has zeroes on the right. The reader supplies the exact
// number of meaningful bits.
export const repack = {
  javascript: `function repack(words, width, bits, total) {
  const size = Math.floor((total + bits - 1) / bits);
  const out = new Array(size).fill(0);
  let pos = 0;
  let scale = 1;
  for (let i = 1; i < width; i++) scale *= 2;
  let divisor = scale;
  for (let j = 0; j < size; j++) {
    let value = 0;
    for (let k = 0; k < bits; k++) {
      value *= 2;
      if (pos < total) {
        const word = words[Math.floor(pos / width)];
        value += Math.floor(word / divisor) % 2;
        pos++;
        if (divisor === 1) {
          divisor = scale;
        } else {
          divisor = Math.floor(divisor / 2);
        }
      }
    }
    out[j] = value;
  }
  return out;
}`,
  python: `def repack(words, width, bits, total):
    size = (total + bits - 1) // bits
    out = [0] * size
    scale = 1
    for i in range(1, width):
        scale *= 2
    for j in range(total):
        divisor = scale
        for k in range(j % width):
            divisor = divisor // 2
        item = words[j // width] // divisor % 2
        slot = j // bits
        out[slot] = 2 * out[slot] + item
    for offset in range(total, size * bits):
        out[size - 1] *= 2
    return out`,
  go: `func repack(words []int, width int, bits int, total int) []int {
  count := (total + bits - 1) / bits
  result := make([]int, count)
  scale := 1
  for i := 1; i < width; i++ {
    scale *= 2
  }
  mask := scale
  for j := 0; j < count * bits; j++ {
    place := j / bits
    result[place] *= 2
    if j < total {
      result[place] += words[j / width] / mask % 2
      mask = mask / 2
      if mask == 0 {
        mask = scale
      }
    }
  }
  return result
}`,
  rust: `fn repack(words: Vec<i64>, width: i64, bits: i64, total: i64) -> Vec<i64> {
  let count = (total + bits - 1) / bits;
  let mut result = vec![0; count as usize];
  let mut scale = 1;
  for i in 1..width {
    scale *= 2;
  }
  let mut divisor = scale;
  for j in 0..count {
    let mut value = 0;
    for k in 0..bits {
      let pos = j * bits + k;
      value *= 2;
      if pos < total {
        value += words[(pos / width) as usize] / divisor % 2;
        divisor = divisor / 2;
        if divisor == 0 {
          divisor = scale;
        }
      }
    }
    result[j as usize] = value;
  }
  return result;
}`,
};

export const bitStreams = {
  pageid: 1598,
  revision: 419296,
  javascript: `function stream(input, packed, decoded, width) {
  const original = readFileBytes(input);
  const total = original.length * width;
  const bytes = repack(original, width, 8, total);
  writeFileBytes(packed, bytes);
  const contents = readFileBytes(packed);
  const output = repack(contents, 8, width, total);
  writeFileBytes(decoded, output);
}

stream("bits", "packed", "unpacked", 1);
stream("ascii", "compressed", "expanded", 7);`,
  python: `def stream(path, packed, decoded, width):
    data = read_file_bytes(path)
    count = len(data) * width
    packet = repack(data, width, 8, count)
    write_file_bytes(packed, packet)
    encoded = read_file_bytes(packed)
    recovered = repack(encoded, 8, width, count)
    write_file_bytes(decoded, recovered)

stream("bits", "packed", "unpacked", 1)
stream("ascii", "compressed", "expanded", 7)`,
  go: `func stream(path string, packed string, decoded string, width int) {
  data := utReadFileBytes(path)
  size := len(data) * width
  packet := repack(data, width, 8, size)
  utWriteFileBytes(packed, packet)
  encoded := utReadFileBytes(packed)
  restored := repack(encoded, 8, width, size)
  utWriteFileBytes(decoded, restored)
}

func main() {
  stream("bits", "packed", "unpacked", 1)
  stream("ascii", "compressed", "expanded", 7)
}`,
  rust: `fn stream(path: &str, packed: &str, decoded: &str, width: i64) {
  let data = read_file_bytes(path);
  let total = data.len() as i64 * width;
  let packet = repack(data, width, 8, total);
  write_file_bytes(packed, &packet);
  let encoded = read_file_bytes(packed);
  let restored = repack(encoded, 8, width, total);
  write_file_bytes(decoded, &restored);
}

fn main() {
  stream("bits", "packed", "unpacked", 1);
  stream("ascii", "compressed", "expanded", 7);
}`,
  runs: [
    ['0101011101010', 'STRING!!'],
    ['11111111', 'Az\0\x7f'],
    ['1', 'A'],
    ['', ''],
  ].map(([bits, ascii]) => {
    const raw = {
      base64: Buffer.from(Array.from(bits, Number)).toString('base64'),
    };
    const encode = (s) => ({
      base64: Buffer.from(
        (s.match(/.{1,8}/gu) ?? []).map((b) =>
          Number.parseInt(b.padEnd(8, '0'), 2)
        )
      ).toString('base64'),
    });
    const text = Array.from(ascii, (c) =>
      c.codePointAt(0).toString(2).padStart(7, '0')
    ).join('');
    return {
      files: { bits: raw, ascii },
      written: {
        packed: encode(bits),
        unpacked: raw,
        compressed: encode(text),
        expanded: ascii,
      },
      stdout: '',
    };
  }),
};
