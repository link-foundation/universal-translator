// The tape wraps at 30,000 byte cells. Source and I/O are separate byte
// streams. A read at EOF clears the cell. Programs have balanced brackets.
const bytes = (data) => ({ base64: Buffer.from(data).toString('base64') });
const vectors = [
  ['', [], []],
  ['-.+.+.', [], [255, 0, 1]],
  ['<+>++.<.>.', [], [2, 1, 2]],
  [',.,.,.', [255, 128], [255, 128, 0]],
  [',[.,]', [65, 98, 10, 0, 3], [65, 98, 10]],
  ['[+[>+<-]]+.', [], [1]],
  ['+++[>++[>++++<-]<-]>>.', [], [24]],
  ['Read a byte, >++++++[<++++++++>-]<.', [1], [49]],
];

export const tape = {
  pageid: 722,
  revision: 417284,
  runs: vectors.map(([program, input, output]) => ({
    files: { 'program.bf': program, 'input.bin': bytes(input) },
    written: { 'output.bin': bytes(output) },
    stdout: '',
  })),
  javascript: `const program = readFileBytes("program.bf");
const input = readFileBytes("input.bin");
const jumps = new Array(program.length).fill(0);
const stack = new Array(program.length).fill(0);
let depth = 0;
for (let i = 0; i < program.length; i++) {
  if (program[i] === 91) {
    stack[depth] = i;
    depth++;
  }
  if (program[i] === 93) {
    depth--;
    const start = stack[depth];
    jumps[start] = i;
    jumps[i] = start;
  }
}
const cells = new Array(30000).fill(0);
const output = [];
let pointer = 0;
let pc = 0;
let offset = 0;
while (pc < program.length) {
  const op = program[pc];
  if (op === 62) pointer = (pointer + 1) % 30000;
  if (op === 60) pointer = (pointer + 29999) % 30000;
  if (op === 43) cells[pointer] = (cells[pointer] + 1) % 256;
  if (op === 45) cells[pointer] = (cells[pointer] + 255) % 256;
  if (op === 46) output.push(cells[pointer]);
  if (op === 44) {
    cells[pointer] = 0;
    if (offset < input.length) {
      cells[pointer] = input[offset];
      offset++;
    }
  }
  if ((op === 91 && cells[pointer] === 0) || (op === 93 && cells[pointer] !== 0)) pc = jumps[pc];
  pc++;
}
writeFileBytes("output.bin", output);`,
  python: `code = read_file_bytes("program.bf")
data = read_file_bytes("input.bin")
memory = [0] * 30000
result = []
ip = 0
cell = 0
pos = 0
while ip < len(code):
    command = code[ip]
    if command == 44:
        memory[cell] = 0
        if pos < len(data):
            memory[cell] = data[pos]
            pos += 1
    elif command == 46:
        result.append(memory[cell])
    elif command == 62:
        cell = (cell + 1) % 30000
    elif command == 60:
        cell = (cell + 29999) % 30000
    elif command == 43:
        memory[cell] = (memory[cell] + 1) % 256
    elif command == 45:
        memory[cell] = (memory[cell] + 255) % 256
    elif command == 91 and memory[cell] == 0:
        nesting = 1
        while nesting > 0:
            ip += 1
            if code[ip] == 91:
                nesting += 1
            elif code[ip] == 93:
                nesting -= 1
    elif command == 93 and memory[cell] != 0:
        level = 1
        while level > 0:
            ip -= 1
            if code[ip] == 93:
                level += 1
            elif code[ip] == 91:
                level -= 1
    ip += 1
write_file_bytes("output.bin", result)`,
  go: `func main() {
    source := utReadFileBytes("program.bf")
    stream := utReadFileBytes("input.bin")
    out := []int{}
    tape := make([]int, 30000)
    cursor := 0
    next := 0
    pc := 0
    for pc < len(source) {
        op := source[pc]
        if op == 43 || op == 45 {
            tape[cursor] = (tape[cursor] + 300 - op) % 256
        } else if op == 62 || op == 60 {
            cursor = (cursor + 30000 + op - 61) % 30000
        } else if op == 44 {
            tape[cursor] = 0
            if next < len(stream) {
                tape[cursor] = stream[next]
                next++
            }
        } else if op == 46 {
            out = append(out, tape[cursor])
        } else if op == 91 && tape[cursor] == 0 || op == 93 && tape[cursor] != 0 {
            delta := 92 - op
            balance := 1
            for balance > 0 {
                pc += delta
                if source[pc] == op {
                    balance++
                } else if source[pc] == 184 - op {
                    balance--
                }
            }
        }
        pc++
    }
    utWriteFileBytes("output.bin", out)
}`,
  rust: `fn main() {
    let code = read_file_bytes("program.bf");
    let bytes = read_file_bytes("input.bin");
    let size = code.len() as i64;
    let mut link = vec![0; size as usize];
    let mut open = 0;
    for i in 0..size {
        if code[i as usize] == 91 {
            link[i as usize] = open;
            open = i;
        }
        if code[i as usize] == 93 {
            let outer = link[open as usize];
            link[open as usize] = i;
            link[i as usize] = open;
            open = outer;
        }
    }
    let mut cells = vec![0; 30000];
    let mut dest: Vec<i64> = vec![];
    let mut address = 0;
    let mut pc = 0;
    let mut index = 0;
    while pc < size {
        let c = code[pc as usize];
        let value = cells[address as usize];
        if c == 60 {
            address = (address + 29999) % 30000;
        } else if c == 62 {
            address = (address + 1) % 30000;
        } else if c == 43 {
            cells[address as usize] = (value + 1) % 256;
        } else if c == 45 {
            cells[address as usize] = (value + 255) % 256;
        } else if c == 46 {
            dest.push(value);
        } else if c == 44 {
            cells[address as usize] = 0;
            if index < bytes.len() as i64 {
                cells[address as usize] = bytes[index as usize];
                index += 1;
            }
        } else if c == 91 && value == 0 || c == 93 && value != 0 {
            pc = link[pc as usize];
        }
        pc += 1;
    }
    write_file_bytes("output.bin", &dest);
}`,
};
