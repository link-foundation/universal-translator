// Check a rolling 55-cell state against a full sequence. The long
// example crosses a ring boundary after the required 165 warm-up terms.
const cases = [
  [292929, 3],
  [0, 6],
  [1, 60],
  [999999999, 10],
];
function sequence([seed, n]) {
  const init = [seed, 1];
  while (init.length < 55) {
    init.push((init.at(-2) - init.at(-1) + 1e9) % 1e9);
  }
  const r = init.map((_, i) => init[(34 * (i + 1)) % 55]);
  while (r.length < 220 + n) {
    r.push((r.at(-55) - r.at(-24) + 1e9) % 1e9);
  }
  return r.slice(220).join(' ');
}
const expected = cases.map(sequence);
if (expected[0] !== '467478574 512932792 539453717') {
  throw new Error('Subtractive generator sample changed');
}
const subtractive = {
  pageid: 7530,
  revision: 418351,
  name: 'sequence',
  inputs: cases,
  expected,
  javascript: `function sequence(seed, n) {
  const ring = new Array(55).fill(0);
  let a = seed;
  let b = 1;
  for (let i = 0; i < 55; i++) {
    ring[(34 * i + 54) % 55] = a;
    const c = (a - b + 1000000000) % 1000000000;
    a = b;
    b = c;
  }
  let out = "";
  for (let k = 0; k < 165 + n; k++) {
    const value = (ring[k % 55] - ring[(k + 31) % 55] + 1000000000) % 1000000000;
    ring[k % 55] = value;
    if (k >= 165) {
      if (k > 165) {
        out += " ";
      }
      out = \`\${out}\${value}\`;
    }
  }
  return out;
}`,
  python: `def sequence(seed, n):
    ring = [0] * 55
    a = seed
    b = 1
    for i in range(55):
        ring[(34 * i + 54) % 55] = a
        c = (a - b + 1000000000) % 1000000000
        a = b
        b = c
    out = ""
    for k in range(165 + n):
        value = (ring[k % 55] - ring[(k + 31) % 55] + 1000000000) % 1000000000
        ring[k % 55] = value
        if k >= 165:
            if k > 165:
                out += " "
            out = f"{out}{value}"
    return out`,
  go: `func sequence(seed int, n int) string {
  ring := make([]int, 55)
  a := seed
  b := 1
  for i := 0; i < 55; i++ {
    ring[(34 * i + 54) % 55] = a
    c := (a - b + 1000000000) % 1000000000
    a = b
    b = c
  }
  out := ""
  for k := 0; k < 165 + n; k++ {
    value := (ring[k % 55] - ring[(k + 31) % 55] + 1000000000) % 1000000000
    ring[k % 55] = value
    if k >= 165 {
      if k > 165 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, value)
    }
  }
  return out
}`,
  rust: `fn sequence(seed: i64, n: i64) -> String {
  let mut ring = vec![0; 55];
  let mut a = seed;
  let mut b = 1;
  for i in 0..55 {
    ring[((34 * i + 54) % 55) as usize] = a;
    let c = (a - b + 1000000000) % 1000000000;
    a = b;
    b = c;
  }
  let mut out = String::new();
  for k in 0..165 + n {
    let value = (ring[(k % 55) as usize] - ring[((k + 31) % 55) as usize] + 1000000000) % 1000000000;
    ring[(k % 55) as usize] = value;
    if k >= 165 {
      if k > 165 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, value);
    }
  }
  return out;
}`,
};

// Shuffle a multiset containing all colors by inside-out Fisher-Yates. The
// native routines partition in place. The oracle uses numeric sorting.
const draws = [
  [3, 12],
  [3, 1],
  [9, 4],
  [12, 17],
  [25, 978],
];
const flag = {
  pageid: 8804,
  revision: 420151,
  name: 'flag',
  inputs: draws,
  expected: draws.map(([size, seed]) => {
    let state = seed;
    const order = [];
    for (let i = 0; i < size; i++) {
      state = (state * 48271) % 2147483647;
      const j = state % (i + 1);
      order.push(i % 3);
      [order[j], order[i]] = [order[i], order[j]];
    }
    const sorted = [...order].sort();
    if (sorted.join() === order.join()) {
      order.reverse();
    }
    return [order, sorted]
      .map((row) => row.map((i) => 'RWB'[i]).join(''))
      .join(' ');
  }),
  javascript: `function flag(size, seed) {
  const balls = new Array(size).fill(0);
  let state = seed;
  let sorted = 1;
  for (let i = 0; i < size; i++) {
    state = state * 48271 % 2147483647;
    const slot = state % (i + 1);
    balls[i] = balls[slot];
    balls[slot] = i % 3;
  }
  for (let t = 1; t < size; t++) {
    if (balls[t - 1] > balls[t]) {
      sorted = 0;
    }
  }
  if (sorted === 1) {
    for (let j = 0; j < Math.floor(size / 2); j++) {
      const tmp = balls[j];
      balls[j] = balls[size - j - 1];
      balls[size - j - 1] = tmp;
    }
  }
  let out = "";
  for (let stage = 0; stage < 2; stage++) {
    if (stage === 1) {
      out += " ";
      let low = 0;
      let mid = 0;
      let high = size - 1;
      while (mid <= high) {
        if (balls[mid] === 0) {
          balls[mid] = balls[low];
          balls[low] = 0;
          low++;
          mid++;
        } else if (balls[mid] === 2) {
          balls[mid] = balls[high];
          balls[high] = 2;
          high--;
        } else {
          mid++;
        }
      }
    }
    for (let k = 0; k < size; k++) {
      if (stage === 1 && k > 0 && balls[k] < balls[k - 1]) {
        return "error";
      }
      if (balls[k] === 0) {
        out += "R";
      } else if (balls[k] === 1) {
        out += "W";
      } else {
        out += "B";
      }
    }
  }
  return out;
}`,
  python: `def flag(size, seed):
    balls = [0] * size
    state = seed
    sorted_ok = 1
    for i in range(size):
        state = state * 48271 % 2147483647
        slot = state % (i + 1)
        balls[i] = balls[slot]
        balls[slot] = i % 3
    for t in range(1, size):
        if balls[t - 1] > balls[t]:
            sorted_ok = 0
    if sorted_ok == 1:
        for j in range(size // 2):
            tmp = balls[j]
            balls[j] = balls[size - j - 1]
            balls[size - j - 1] = tmp
    out = ""
    for stage in range(2):
        if stage == 1:
            out += " "
            low = 0
            mid = 0
            high = size - 1
            while mid <= high:
                if balls[mid] == 0:
                    balls[mid] = balls[low]
                    balls[low] = 0
                    low += 1
                    mid += 1
                elif balls[mid] == 2:
                    balls[mid] = balls[high]
                    balls[high] = 2
                    high -= 1
                else:
                    mid += 1
        for k in range(size):
            if stage == 1 and k > 0 and balls[k] < balls[k - 1]:
                return "error"
            if balls[k] == 0:
                out += "R"
            elif balls[k] == 1:
                out += "W"
            else:
                out += "B"
    return out`,
  go: `func flag(size int, seed int) string {
  balls := make([]int, size)
  state := seed
  sorted := 1
  for i := 0; i < size; i++ {
    state = state * 48271 % 2147483647
    slot := state % (i + 1)
    balls[i] = balls[slot]
    balls[slot] = i % 3
  }
  for t := 1; t < size; t++ {
    if balls[t - 1] > balls[t] {
      sorted = 0
    }
  }
  if sorted == 1 {
    for j := 0; j < size / 2; j++ {
      tmp := balls[j]
      balls[j] = balls[size - j - 1]
      balls[size - j - 1] = tmp
    }
  }
  out := ""
  for stage := 0; stage < 2; stage++ {
    if stage == 1 {
      out += " "
      low := 0
      mid := 0
      high := size - 1
      for mid <= high {
        if balls[mid] == 0 {
          balls[mid] = balls[low]
          balls[low] = 0
          low++
          mid++
        } else if balls[mid] == 2 {
          balls[mid] = balls[high]
          balls[high] = 2
          high--
        } else {
          mid++
        }
      }
    }
    for k := 0; k < size; k++ {
      if stage == 1 && k > 0 && balls[k] < balls[k - 1] {
        return "error"
      }
      if balls[k] == 0 {
        out += "R"
      } else if balls[k] == 1 {
        out += "W"
      } else {
        out += "B"
      }
    }
  }
  return out
}`,
  rust: `fn flag(size: i64, seed: i64) -> String {
  let mut balls = vec![0; size as usize];
  let mut state = seed;
  let mut sorted = 1;
  for i in 0..size {
    state = state * 48271 % 2147483647;
    let slot = state % (i + 1);
    balls[i as usize] = balls[slot as usize];
    balls[slot as usize] = i % 3;
  }
  for t in 1..size {
    if balls[(t - 1) as usize] > balls[t as usize] {
      sorted = 0;
    }
  }
  if sorted == 1 {
    for j in 0..size / 2 {
      let tmp = balls[j as usize];
      balls[j as usize] = balls[(size - j - 1) as usize];
      balls[(size - j - 1) as usize] = tmp;
    }
  }
  let mut out = String::new();
  for stage in 0..2 {
    if stage == 1 {
      out.push_str(" ");
      let mut low = 0;
      let mut mid = 0;
      let mut high = size - 1;
      while mid <= high {
        if balls[mid as usize] == 0 {
          balls[mid as usize] = balls[low as usize];
          balls[low as usize] = 0;
          low += 1;
          mid += 1;
        } else if balls[mid as usize] == 2 {
          balls[mid as usize] = balls[high as usize];
          balls[high as usize] = 2;
          high -= 1;
        } else {
          mid += 1;
        }
      }
    }
    for k in 0..size {
      if stage == 1 && k > 0 && balls[k as usize] < balls[(k - 1) as usize] {
        return String::from("error");
      }
      if balls[k as usize] == 0 {
        out.push_str("R");
      } else if balls[k as usize] == 1 {
        out.push_str("W");
      } else {
        out.push_str("B");
      }
    }
  }
  return out;
}`,
};
export const randomStreams = [flag, subtractive];
