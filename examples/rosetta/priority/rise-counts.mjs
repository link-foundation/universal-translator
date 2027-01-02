// Enumerate the first 200 directly, then use the pinned ten-millionth
// value. The programs count admissible suffixes for up to eight places
// and use these counts to select each rank, excluding leading zeroes.
const list = [];
for (let n = 1; list.length < 200; n++) {
  const digits = Array.from(String(n), Number);
  let balance = 0;
  for (let i = 1; i < digits.length; i++) {
    balance += Math.sign(digits[i] - digits[i - 1]);
  }
  if (!balance) {
    list.push(n);
  }
}
const rises = {
  pageid: 13068,
  revision: 419351,
  name: 'selectRanks',
  inputs: [
    [1, 200],
    [10000000, 10000000],
  ],
  expected: [list.join(' '), '41909002'],
  // For r remaining comparisons, only balances -r..r can occur.
  // The earlier rows occupy 1 + 3 + ... + (2r - 1) = r² groups of ten.
  javascript: `function selectRanks(first, last) {
  const ways = new Array(640).fill(0);
  for (let d = 0; d < 10; d++) ways[d] = 1;
  for (let r = 1; r < 8; r++) {
    for (let a = 0; a < 10; a++) {
      for (let b = 0; b < 10; b++) {
        let shift = 0;
        if (b > a) shift = 1;
        if (b < a) shift = -1;
        for (let k = 1 - r; k < r; k++) {
          const target = (r * r + r + k + shift) * 10 + a;
          ways[target] += ways[(r * r - r + k) * 10 + b];
        }
      }
    }
  }
  let out = "";
  for (let rank = first; rank < last + 1; rank++) {
    let order = rank;
    let left = 0;
    let previous = -1;
    let need = 0;
    let candidate = 1;
    let value = 0;
    while (left >= 0) {
      let next = need;
      if (previous >= 0 && candidate > previous) next--;
      if (candidate < previous) next++;
      let count = 0;
      if (next >= 0 - left && next <= left) {
        count = ways[(left * left + left + next) * 10 + candidate];
      }
      if (order > count) {
        order -= count;
        candidate++;
        if (candidate === 10) {
          left++;
          candidate = 1;
        }
      } else {
        value = value * 10 + candidate;
        previous = candidate;
        candidate = 0;
        need = next;
        left--;
      }
    }
    if (rank > first) out += " ";
    out = \`\${out}\${value}\`;
  }
  return out;
}`,
  python: `def selectRanks(first, last):
    ways = [0] * 640
    for d in range(10):
        ways[d] = 1
    for r in range(1, 8):
        for a in range(10):
            for b in range(10):
                shift = 0
                if b > a:
                    shift = 1
                if b < a:
                    shift = -1
                for k in range(1 - r, r):
                    target = (r * r + r + k + shift) * 10 + a
                    ways[target] += ways[(r * r - r + k) * 10 + b]
    out = ""
    for rank in range(first, last + 1):
        order = rank
        left = 0
        previous = -1
        need = 0
        candidate = 1
        value = 0
        while left >= 0:
            following = need
            if previous >= 0 and candidate > previous:
                following -= 1
            if candidate < previous:
                following += 1
            count = 0
            if following >= 0 - left and following <= left:
                count = ways[(left * left + left + following) * 10 + candidate]
            if order > count:
                order -= count
                candidate += 1
                if candidate == 10:
                    left += 1
                    candidate = 1
            else:
                value = value * 10 + candidate
                previous = candidate
                candidate = 0
                need = following
                left -= 1
        if rank > first:
            out += " "
        out = f"{out}{value}"
    return out`,
  go: `func selectRanks(first int, last int) string {
  ways := make([]int, 1600)
  for d := 0; d < 10; d++ { ways[d * 20 + 10] = 1 }
  for r := 1; r < 8; r++ {
    for a := 0; a < 10; a++ {
      for b := 0; b < 10; b++ {
        shift := 0
        if b > a { shift = 1 }
        if b < a { shift = -1 }
        for k := 10 - r; k < 11 + r; k++ {
          ways[r * 200 + a * 20 + k] += ways[(r - 1) * 200 + b * 20 + k - shift]
        }
      }
    }
  }
  out := ""
  for rank := first; rank < last + 1; rank++ {
    order := rank
    left := 0
    previous := -1
    need := 10
    candidate := 1
    value := 0
    for left >= 0 {
      next := need
      if previous >= 0 && candidate > previous { next-- }
      if candidate < previous { next++ }
      count := ways[left * 200 + candidate * 20 + next]
      if order > count {
        order -= count
        candidate++
        if candidate == 10 {
          left++
          candidate = 1
        }
      } else {
        value = value * 10 + candidate
        previous = candidate
        candidate = 0
        need = next
        left--
      }
    }
    if rank > first { out += " " }
    out = fmt.Sprintf("%v%v", out, value)
  }
  return out
}`,
  rust: `fn selectRanks(first: i64, last: i64) -> String {
  let mut ways = vec![0; 1600];
  for d in 0..10 { ways[(d * 20 + 10) as usize] = 1; }
  for r in 1..8 {
    for a in 0..10 {
      for b in 0..10 {
        let mut shift = 0;
        if b > a { shift = 1; }
        if b < a { shift = -1; }
        for k in 10 - r..11 + r {
          let add = ways[((r - 1) * 200 + b * 20 + k - shift) as usize];
          ways[(r * 200 + a * 20 + k) as usize] += add;
        }
      }
    }
  }
  let mut out = String::new();
  for rank in first..last + 1 {
    let mut order = rank;
    let mut left = 0;
    let mut previous = -1;
    let mut need = 10;
    let mut candidate = 1;
    let mut value = 0;
    while left >= 0 {
      let mut next = need;
      if previous >= 0 && candidate > previous { next -= 1; }
      if candidate < previous { next += 1; }
      let count = ways[(left * 200 + candidate * 20 + next) as usize];
      if order > count {
        order -= count;
        candidate += 1;
        if candidate == 10 {
          left += 1;
          candidate = 1;
        }
      } else {
        value = value * 10 + candidate;
        previous = candidate;
        candidate = 0;
        need = next;
        left -= 1;
      }
    }
    if rank > first { out.push_str(" "); }
    out = format!("{}{}", out, value);
  }
  out
}`,
};
export const riseCounts = [rises];
