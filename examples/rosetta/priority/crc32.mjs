// Reflected polynomial 0xedb88320. Use nonnegative integer arithmetic so
// JavaScript cannot turn the top bit into a negative signed right shift.
const samples = [
  ['The quick brown fox jumps over the lazy dog', 1095738169],
  ['123456789', 3421780262],
  ['', 0],
  [{ base64: 'AP8BgA==' }, 1803508112],
];

export const checksum = {
  pageid: 8170,
  revision: 419977,
  runs: samples.map(([data, result]) => ({
    files: { 'data.bin': data },
    stdout: `${result}\n`,
  })),
  source: `import { readFileBytes } from "./common-library.mjs";

function exclusive(left, right) {
  let power = 1;
  let value = 0;
  while (left > 0 || right > 0) {
    if (left % 2 !== right % 2) value += power;
    power *= 2;
    left = Math.floor(left / 2);
    right = Math.floor(right / 2);
  }
  return value;
}

function crc(bytes) {
  let state = 4294967295;
  for (let i = 0; i < bytes.length; i++) {
    state = exclusive(state, bytes[i]);
    for (let j = 0; j < 8; j++) {
      const low = state % 2;
      state = Math.floor(state / 2);
      if (low === 1) state = exclusive(state, 3988292384);
    }
  }
  return 4294967295 - state;
}

const data = readFileBytes("data.bin");
console.log(crc(data));
`,
  sources: {
    python: `from common_library import read_file_bytes

def mix(value):
    taps = 3988292384
    result = 0
    weight = 1
    for i in range(32):
        result += ((value + taps) % 2) * weight
        weight *= 2
        taps = taps // 2
        value = value // 2
    return result

def crc(data):
    state = 4294967295
    for i in range(len(data)):
        byte = data[i]
        for j in range(8):
            feedback = (state + byte) % 2
            state = state // 2
            byte = byte // 2
            if feedback == 1:
                state = mix(state)
    return 4294967295 - state

contents = read_file_bytes("data.bin")
print(crc(contents))
`,
    go: `package main

import "fmt"

func exclusive(a int, b int) int {
  weight := 1
  total := 0
  for i := 0; i < 32; i++ {
    if a % 2 != b % 2 {
      total += weight
    }
    a = a / 2
    b = b / 2
    weight *= 2
  }
  return total
}

func crc(bytes []int) int {
  state := 4294967295
  for i := 0; i < len(bytes); i++ {
    word := exclusive(state, bytes[i])
    for j := 0; j < 8; j++ {
      if word % 2 == 0 {
        word = word / 2
      } else {
        word = exclusive(word / 2, 3988292384)
      }
    }
    state = word
  }
  return 4294967295 - state
}

func main() {
  data := utReadFileBytes("data.bin")
  fmt.Println(crc(data))
}
`,
    rust: `mod common_library;
use common_library::read_file_bytes;

fn feedback(mut state: i64) -> i64 {
  let mut polynomial: i64 = 3988292384;
  let mut weight = 1;
  let mut result = 0;
  for k in 0..32 {
    if state % 2 != polynomial % 2 {
      result += weight;
    }
    state = state / 2;
    polynomial = polynomial / 2;
    weight *= 2;
  }
  return result;
}

fn crc(data: Vec<i64>) -> i64 {
  let mut state = 4294967295;
  for i in 0..data.len() as i64 {
    let mut byte = data[i as usize];
    for j in 0..8 {
      let mix = (state + byte) % 2;
      state = state / 2;
      if mix != 0 {
        state = feedback(state);
      }
      byte = byte / 2;
    }
  }
  return 4294967295 - state;
}

fn main() {
  let data = read_file_bytes("data.bin");
  println!("{}", crc(data));
}
`,
  },
};
