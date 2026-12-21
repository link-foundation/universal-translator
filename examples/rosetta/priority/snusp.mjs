// Core SNUSP only. LF and CRLF delimit ASCII rows. Missing cells in a
// ragged rectangle are spaces. Falling off the rectangle ends execution.
const binary = (data) => ({ base64: Buffer.from(data).toString('base64') });
const vectors = [
  ['', [], []],
  ['-.+.+.', [], [255, 0, 1]],
  ['+++...\nabc$<++>.<.', [], [0, 2]],
  ['?,.+?.!.+.', [], [0, 1, 2]],
  ['$,.,.,.', [255, 128], [255, 128, 0]],
  ['$+\\\r\n\r\n  .', [], [1]],
  ['   .\n$+\\\n  \\/', [], [1]],
  ['+++!/.-\\\n    \\? /', [], [3, 2, 1]],
  [' $+/.\n ..', [], []],
];

export const snusp = {
  pageid: 1194,
  revision: 417973,
  runs: vectors.map(([program, input, output]) => ({
    files: { 'program.sn': program, 'input.bin': binary(input) },
    written: { 'output.bin': binary(output) },
    stdout: '',
  })),
  javascript: `const program = readFileBytes("program.sn");
const input = readFileBytes("input.bin");
const starts = [];
const lengths = [];
let x = 0;
let y = 0;
let width = 0;
let first = 0;
while (first < program.length) {
  let end = first;
  while (end < program.length && program[end] !== 10 && program[end] !== 13) {
    if (program[end] === 36) {
      y = starts.length;
      x = end - first;
    }
    end++;
  }
  starts.push(first);
  lengths.push(end - first);
  if (end - first > width) width = end - first;
  if (end < program.length && program[end] === 13) end++;
  if (end < program.length && program[end] === 10) end++;
  first = end;
}
const cells = new Array(30000).fill(0);
const output = [];
let cursor = 0;
let pos = 0;
let dx = 1;
let dy = 0;
while (x >= 0 && x < width && y >= 0 && y < starts.length) {
  let op = 32;
  if (x < lengths[y]) op = program[starts[y] + x];
  if (op === 44) {
    cells[cursor] = 0;
    if (pos < input.length) {
      cells[cursor] = input[pos];
      pos++;
    }
  }
  if (op === 46) output.push(cells[cursor]);
  if (op === 62) cursor = (cursor + 1) % 30000;
  if (op === 60) cursor = (cursor + 29999) % 30000;
  if (op === 43) cells[cursor] = (cells[cursor] + 1) % 256;
  if (op === 45) cells[cursor] = (cells[cursor] + 255) % 256;
  if (op === 47 || op === 92) {
    let sign = 1;
    if (op === 47) sign = -1;
    const old = dx;
    dx = sign * dy;
    dy = sign * old;
  }
  let steps = 1;
  if (op === 33 || (op === 63 && cells[cursor] === 0)) steps = 2;
  x += steps * dx;
  y += steps * dy;
}
writeFileBytes("output.bin", output);`,
  python: `code = read_file_bytes("program.sn")
data = read_file_bytes("input.bin")
rows = 0
cols = 0
size = 0
for byte in code:
    if byte == 10:
        rows += 1
        size = 0
    elif byte != 13:
        size += 1
        if size > cols:
            cols = size
if size > 0:
    rows += 1
grid = [32] * (rows * cols)
a = 0
b = 0
r = 0
c = 0
for index in range(len(code)):
    symbol = code[index]
    if symbol == 10:
        a += 1
        b = 0
    elif symbol != 13:
        grid[a * cols + b] = symbol
        if symbol == 36:
            r = a
            c = b
        b += 1
tape = [0] * 30000
head = 0
offset = 0
result = []
horizontal = [1, 0, -1, 0]
vertical = [0, 1, 0, -1]
direction = 0
while r >= 0 and c >= 0 and r < rows and c < cols:
    command = grid[r * cols + c]
    distance = 1
    if command == 92:
        direction = (5 - direction) % 4
    elif command == 47:
        direction = 3 - direction
    elif command == 33 or (command == 63 and tape[head] == 0):
        distance = 2
    elif command == 44:
        tape[head] = 0
        if offset < len(data):
            tape[head] = data[offset]
            offset += 1
    elif command == 46:
        result.append(tape[head])
    elif command == 43:
        tape[head] = (tape[head] + 1) % 256
    elif command == 45:
        tape[head] = (tape[head] + 255) % 256
    elif command == 60:
        head = (head + 29999) % 30000
    elif command == 62:
        head = (head + 1) % 30000
    r += distance * vertical[direction]
    c += distance * horizontal[direction]
write_file_bytes("output.bin", result)`,
  go: `func main() {
    code := utReadFileBytes("program.sn")
    stream := utReadFileBytes("input.bin")
    begin := []int{}
    lengths := []int{}
    row := 0
    col := 0
    start := 0
    width := 0
    for i := 0; i <= len(code); i++ {
        if i == len(code) || code[i] == 10 {
            if start < len(code) {
                n := i - start
                if n > 0 && code[i - 1] == 13 {
                    n--
                }
                begin = append(begin, start)
                lengths = append(lengths, n)
                if width < n {
                    width = n
                }
            }
            start = i + 1
        } else if code[i] == 36 {
            row = len(begin)
            col = i - start
        }
    }
    out := []int{}
    memory := make([]int, 30000)
    pointer := 0
    next := 0
    right := 1
    down := 0
    for col >= 0 && row >= 0 && col < width && row < len(begin) {
        b := 32
        if col < lengths[row] {
            b = code[begin[row] + col]
        }
        if b == 43 || b == 45 {
            memory[pointer] = (memory[pointer] + 300 - b) % 256
        } else if b == 60 || b == 62 {
            pointer = (pointer + 30000 + b - 61) % 30000
        } else if b == 44 {
            memory[pointer] = 0
            if next < len(stream) {
                memory[pointer] = stream[next]
                next++
            }
        } else if b == 46 {
            out = append(out, memory[pointer])
        } else if b == 92 {
            tmp := right
            right = down
            down = tmp
        } else if b == 47 {
            old := down
            down = 0 - right
            right = 0 - old
        } else if b == 33 || b == 63 && memory[pointer] == 0 {
            col += right
            row += down
        }
        col += right
        row += down
    }
    utWriteFileBytes("output.bin", out)
}`,
  rust: `fn main() {
    let source = read_file_bytes("program.sn");
    let input = read_file_bytes("input.bin");
    let mut starts: Vec<i64> = Vec::new();
    let mut sizes: Vec<i64> = Vec::new();
    let mut width: i64 = 0;
    let mut x: i64 = 0;
    let mut y: i64 = 0;
    let mut i: i64 = 0;
    while i < source.len() as i64 {
        let start = i;
        starts.push(start);
        while i < source.len() as i64 && source[i as usize] != 10 {
            if source[i as usize] == 36 {
                x = i - start;
                y = starts.len() as i64 - 1;
            }
            i += 1;
        }
        let mut len = i - start;
        if len > 0 && source[(i - 1) as usize] == 13 {
            len -= 1;
        }
        if len > width {
            width = len;
        }
        sizes.push(len);
        i += 1;
    }
    let mut tape = vec![0; 30000];
    let mut output: Vec<i64> = Vec::new();
    let mut dx: i64 = 1;
    let mut dy: i64 = 0;
    let mut index: i64 = 0;
    let mut offset: i64 = 0;
    while x >= 0 && y >= 0 && x < width && y < starts.len() as i64 {
        let mut op: i64 = 32;
        if x < sizes[y as usize] {
            let at = starts[y as usize] + x;
            op = source[at as usize];
        }
        if op == 62 {
            index = (index + 1) % 30000;
        }
        if op == 60 {
            index = (index + 29999) % 30000;
        }
        if op == 43 {
            tape[index as usize] = (tape[index as usize] + 1) % 256;
        }
        if op == 45 {
            tape[index as usize] = (tape[index as usize] + 255) % 256;
        }
        if op == 44 {
            tape[index as usize] = 0;
            if offset < input.len() as i64 {
                tape[index as usize] = input[offset as usize];
                offset += 1;
            }
        }
        if op == 46 {
            output.push(tape[index as usize]);
        }
        if op == 92 || op == 47 {
            let previous = dy;
            dy = dx;
            dx = previous;
            if op == 47 {
                dx = 0 - dx;
                dy = 0 - dy;
            }
        }
        let mut jump: i64 = 1;
        if op == 33 || (op == 63 && tape[index as usize] == 0) {
            jump = 2;
        }
        x += dx * jump;
        y += dy * jump;
    }
    write_file_bytes("output.bin", &output);
}`,
};
