// Read signed decimal machine words independently of the byte stream.
// The greeting modifies its own operands. The echo program biases a byte
// by one before testing for EOF, then restores it (including NUL).
const hello =
  '15 17 -1 17 -1 -1 16 1 -1 16 3 -1 15 15 0 0 -1 72 101 108 108 111 44 32 119 111 114 108 100 33 10 0';
const echo =
  '\t-1 15 -42\r\n16 15 -7\n17\t15 9  15 -1 -33\n18 18 0\n0 -1 +1 0\n';
const bytes = (data) => ({ base64: Buffer.from(data).toString('base64') });

export const subleq = {
  pageid: 10591,
  revision: 420002,
  runs: [
    [hello, [], 'Hello, world!\n'],
    [echo, [], []],
    [echo, [0, 65, 128, 255, 0], [0, 65, 128, 255, 0]],
    ['9 10 6 9 -1 0 10 10 -1 63 12', [], []],
    ['9 10 -1 10 -1 -1 10 10 -1 12 75', [], '?'],
  ].map(([program, input, output]) => ({
    files: { 'machine.txt': program, 'input.bin': bytes(input) },
    written: { 'output.bin': bytes(output) },
    stdout: '',
  })),
  javascript: `const source = readFileBytes("machine.txt");
const input = readFileBytes("input.bin");
const memory = [];
let sign = 1;
let number = 0;
let digits = 0;
for (let i = 0; i <= source.length; i++) {
  let token = 32;
  if (i < source.length) {
    token = source[i];
  }
  if (token >= 48 && token <= 57) {
    number = number * 10 + token - 48;
    digits++;
  } else if (token === 45) {
    sign = -1;
  } else if (digits > 0) {
    memory.push(sign * number);
    number = 0;
    sign = 1;
    digits = 0;
  }
}
let pc = 0;
let pos = 0;
const output = [];
while (pc >= 0 && pc + 2 < memory.length) {
  const a = memory[pc];
  const b = memory[pc + 1];
  const c = memory[pc + 2];
  pc += 3;
  if (a === -1) {
    memory[b] = -1;
    if (pos < input.length) {
      memory[b] = input[pos];
      pos++;
    }
  } else if (b === -1) {
    output.push(memory[a]);
  } else {
    memory[b] -= memory[a];
    if (memory[b] <= 0) {
      pc = c;
    }
  }
}
writeFileBytes("output.bin", output);`,
  python: `code = read_file_bytes("machine.txt")
data = read_file_bytes("input.bin")
words = []
p = 0
while p < len(code):
    if code[p] <= 32:
        p += 1
    else:
        factor = 1
        if code[p] == 45:
            factor = -1
            p += 1
        elif code[p] == 43:
            p += 1
        value = 0
        while p < len(code) and code[p] > 32:
            value = value * 10 + factor * (code[p] - 48)
            p += 1
        words.append(value)
output = []
ip = 0
cursor = 0
while ip >= 0 and ip + 2 < len(words):
    source = words[ip]
    dest = words[ip + 1]
    branch = words[ip + 2]
    ip += 3
    if source == -1:
        ch = -1
        if cursor < len(data):
            ch = data[cursor]
            cursor += 1
        words[dest] = ch
    elif dest == -1:
        output.append(words[source])
    else:
        difference = words[dest] - words[source]
        words[dest] = difference
        if difference <= 0:
            ip = branch
write_file_bytes("output.bin", output)`,
  go: `func main() {
    program := utReadFileBytes("machine.txt")
    stream := utReadFileBytes("input.bin")
    mem := []int{}
    start := 0
    for end := 0; end <= len(program); end++ {
        if end == len(program) || program[end] <= 32 {
            if start < end {
                scale := 1
                sum := 0
                for k := end - 1; k >= start; k-- {
                    digit := program[k]
                    if digit == 45 {
                        sum = -sum
                    } else if digit != 43 {
                        sum += (digit - 48) * scale
                        scale *= 10
                    }
                }
                mem = append(mem, sum)
            }
            start = end + 1
        }
    }
    out := []int{}
    pc := 0
    offset := 0
    for pc >= 0 && pc + 2 < len(mem) {
        a := mem[pc]
        b := mem[pc + 1]
        jump := mem[pc + 2]
        next := pc + 3
        if a == -1 {
            if offset == len(stream) {
                mem[b] = -1
            } else {
                mem[b] = stream[offset]
                offset++
            }
        } else if b == -1 {
            out = append(out, mem[a])
        } else {
            mem[b] = mem[b] - mem[a]
            if mem[b] < 1 {
                next = jump
            }
        }
        pc = next
    }
    utWriteFileBytes("output.bin", out)
}`,
  rust: `fn main() {
    let source = read_file_bytes("machine.txt");
    let input = read_file_bytes("input.bin");
    let mut ram: Vec<i64> = vec![];
    let mut pos = 0;
    let size = source.len() as i64;
    while pos < size {
        let first = source[pos as usize];
        pos += 1;
        if first > 32 {
            let mut value = 0;
            if first >= 48 {
                value = first - 48;
            }
            while pos < size && source[pos as usize] >= 48 {
                value = 10 * value + source[pos as usize] - 48;
                pos += 1;
            }
            if first == 45 {
                value = 0 - value;
            }
            ram.push(value);
        }
    }
    let mut output: Vec<i64> = vec![];
    let mut ip: i64 = 0;
    let mut used = 0;
    while ip >= 0 && ip + 2 < ram.len() as i64 {
        let a = ram[ip as usize];
        let b = ram[(ip + 1) as usize];
        let c = ram[(ip + 2) as usize];
        ip += 3;
        if a == -1 {
            let mut byte: i64 = -1;
            if used < input.len() as i64 {
                byte = input[used as usize];
                used += 1;
            }
            ram[b as usize] = byte;
        } else if b == -1 {
            output.push(ram[a as usize]);
        } else {
            let x = ram[a as usize];
            ram[b as usize] -= x;
            if ram[b as usize] <= 0 {
                ip = c;
            }
        }
    }
    write_file_bytes("output.bin", &output);
}`,
};
