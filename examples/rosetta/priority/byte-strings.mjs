// Unsigned lexicographic order, half-open slices and byte replacement.
// The copy changes before we write the original to detect shared storage.
const binary = (data) => ({ base64: Buffer.from(data).toString('base64') });
const vectors = [
  [[], []],
  [[], [0]],
  [[0], []],
  [
    [97, 0, 98],
    [97, 0, 98],
  ],
  [
    [97, 0, 98],
    [97, 0, 98, 0],
  ],
  [
    [0, 0, 255],
    [0, 1, 0],
  ],
  [[255], [127]],
  [Array.from({ length: 256 }, (_, i) => i), [0, 1, 2]],
];

export const byteStrings = {
  pageid: 1982,
  revision: 417014,
  runs: vectors.map(([a, b]) => {
    const order = Math.sign(Buffer.compare(Buffer.from(a), Buffer.from(b)));
    const copy = [...a, 255];
    copy[0] = (copy[0] + 1) % 256;
    return {
      files: { 'a.bin': binary(a), 'b.bin': binary(b) },
      written: {
        'compare.bin': binary([order + 1, Number(!a.length)]),
        'copy.bin': binary(copy),
        'original.bin': binary(a),
        'slice.bin': binary(a.slice(1, -1)),
        'replaced.bin': binary(a.flatMap((c) => (c === 0 ? b : [c]))),
        'joined.bin': binary([...a, ...b]),
      },
      stdout: '',
    };
  }),
  javascript: `function compare(a, b) {
  let i = 0;
  while (i < a.length && i < b.length) {
    if (a[i] < b[i]) return 0;
    if (a[i] > b[i]) return 2;
    i++;
  }
  if (a.length === b.length) return 1;
  if (i === a.length) return 0;
  return 2;
}

function section(data, start, end) {
  const part = [];
  for (let i = start; i < end; i++) part.push(data[i]);
  return part;
}

function replace(data, target, replacement) {
  const out = [];
  for (let i = 0; i < data.length; i++) {
    if (data[i] === target) {
      for (let j = 0; j < replacement.length; j++) out.push(replacement[j]);
    } else {
      out.push(data[i]);
    }
  }
  return out;
}

function join(left, right) {
  const result = [];
  for (let i = 0; i < left.length; i++) result.push(left[i]);
  for (let j = 0; j < right.length; j++) result.push(right[j]);
  return result;
}

const first = readFileBytes("a.bin");
const second = readFileBytes("b.bin");
const info = [0, 0];
info[0] = compare(first, second);
if (first.length === 0) info[1] = 1;
writeFileBytes("compare.bin", info);
const copy = section(first, 0, first.length);
copy.push(255);
copy[0] = (copy[0] + 1) % 256;
writeFileBytes("copy.bin", copy);
writeFileBytes("original.bin", first);
const middle = section(first, 1, first.length - 1);
writeFileBytes("slice.bin", middle);
const changed = replace(first, 0, second);
writeFileBytes("replaced.bin", changed);
const joined = join(first, second);
writeFileBytes("joined.bin", joined);`,
  python: `def compare(a, b):
    for i in range(len(a)):
        if i == len(b) or a[i] > b[i]:
            return 2
        if a[i] < b[i]:
            return 0
    if len(b) > len(a):
        return 0
    return 1

def section(data, start, stop):
    result = []
    for pos in range(start, stop):
        result.append(data[pos])
    return result

def replace(data, target, other):
    result = []
    for i in range(len(data)):
        if data[i] != target:
            result.append(data[i])
        else:
            for j in range(len(other)):
                result.append(other[j])
    return result

def join(a, b):
    result = [0] * (len(a) + len(b))
    for i in range(len(a)):
        result[i] = a[i]
    for j in range(len(b)):
        result[len(a) + j] = b[j]
    return result

first = read_file_bytes("a.bin")
second = read_file_bytes("b.bin")
info = []
info.append(compare(first, second))
if len(first) == 0:
    info.append(1)
else:
    info.append(0)
write_file_bytes("compare.bin", info)
copy = section(first, 0, len(first))
copy.append(255)
copy[0] = (copy[0] + 1) % 256
write_file_bytes("copy.bin", copy)
write_file_bytes("original.bin", first)
part = section(first, 1, len(first) - 1)
write_file_bytes("slice.bin", part)
changed = replace(first, 0, second)
write_file_bytes("replaced.bin", changed)
together = join(first, second)
write_file_bytes("joined.bin", together)`,
  go: `func compare(a []int, b []int) int {
    pos := 0
    for pos < len(a) && pos < len(b) && a[pos] == b[pos] {
        pos++
    }
    if pos == len(a) && pos == len(b) {
        return 1
    }
    if pos == len(a) || pos < len(b) && a[pos] < b[pos] {
        return 0
    }
    return 2
}

func section(data []int, start int, end int) []int {
    part := []int{}
    for k := start; k < end; k++ {
        part = append(part, data[k])
    }
    return part
}

func replace(data []int, target int, replacement []int) []int {
    out := []int{}
    for k := 0; k < len(data); k++ {
        if data[k] == target {
            for j := 0; j < len(replacement); j++ {
                out = append(out, replacement[j])
            }
        } else {
            out = append(out, data[k])
        }
    }
    return out
}

func join(a []int, b []int) []int {
    result := make([]int, len(a) + len(b))
    for i := 0; i < len(result); i++ {
        if i < len(a) {
            result[i] = a[i]
        } else {
            result[i] = b[i - len(a)]
        }
    }
    return result
}

func main() {
    a := utReadFileBytes("a.bin")
    b := utReadFileBytes("b.bin")
    status := []int{0, 0}
    status[0] = compare(a, b)
    if len(a) == 0 {
        status[1] = 1
    }
    utWriteFileBytes("compare.bin", status)
    duplicate := section(a, 0, len(a))
    duplicate = append(duplicate, 255)
    duplicate[0] = (duplicate[0] + 1) % 256
    utWriteFileBytes("copy.bin", duplicate)
    utWriteFileBytes("original.bin", a)
    part := section(a, 1, len(a) - 1)
    utWriteFileBytes("slice.bin", part)
    changed := replace(a, 0, b)
    utWriteFileBytes("replaced.bin", changed)
    both := join(a, b)
    utWriteFileBytes("joined.bin", both)
}`,
  rust: `fn compare(a: Vec<i64>, b: Vec<i64>) -> i64 {
    for k in 0..b.len() as i64 {
        if k == a.len() as i64 || a[k as usize] < b[k as usize] {
            return 0;
        }
        if a[k as usize] > b[k as usize] {
            return 2;
        }
    }
    if a.len() == b.len() {
        return 1;
    }
    return 2;
}

fn section(bytes: Vec<i64>, start: i64, end: i64) -> Vec<i64> {
    let mut part: Vec<i64> = vec![];
    for i in start..end {
        part.push(bytes[i as usize]);
    }
    return part;
}

fn replace(data: Vec<i64>, target: i64, replacement: Vec<i64>) -> Vec<i64> {
    let mut result: Vec<i64> = vec![];
    for i in 0..data.len() as i64 {
        let c = data[i as usize];
        if c != target {
            result.push(c);
        } else {
            for j in 0..replacement.len() as i64 {
                result.push(replacement[j as usize]);
            }
        }
    }
    return result;
}

fn join(first: Vec<i64>, second: Vec<i64>) -> Vec<i64> {
    let mut both = Vec::new();
    for i in 0..first.len() as i64 {
        both.push(first[i as usize]);
    }
    for k in 0..second.len() as i64 {
        both.push(second[k as usize]);
    }
    return both;
}

fn main() {
    let source = read_file_bytes("a.bin");
    let n = source.len() as i64;
    let mut status = vec![0, 0];
    status[0] = compare(source.clone(), read_file_bytes("b.bin"));
    if n == 0 {
        status[1] = 1;
    }
    write_file_bytes("compare.bin", &status);
    let mut duplicate = section(source.clone(), 0, n);
    duplicate.push(255);
    duplicate[0] = (duplicate[0] + 1) % 256;
    write_file_bytes("copy.bin", &duplicate);
    write_file_bytes("original.bin", &source);
    let part = section(source.clone(), 1, n - 1);
    write_file_bytes("slice.bin", &part);
    let changed = replace(source.clone(), 0, read_file_bytes("b.bin"));
    write_file_bytes("replaced.bin", &changed);
    let both = join(source, read_file_bytes("b.bin"));
    write_file_bytes("joined.bin", &both);
}`,
};
