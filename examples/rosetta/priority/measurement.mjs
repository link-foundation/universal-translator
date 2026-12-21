// Check the first 100 lengths and the thousandth. See the independent
// set-of-distances oracle in experiments/issue-57-session/sequence-reference.mjs.
export const measurement = {
  pageid: 21050,
  revision: 420880,
  name: 'segments',
  inputs: [
    [1, 1],
    [5, 5],
    [1000, 100],
  ],
  expected: [
    '1 / 1',
    '1 2 4 5 8 / 8',
    '1 2 4 5 8 10 14 15 16 21 22 25 26 28 33 34 35 36 38 40 42 46 48 49 50 53 57 60 62 64 65 70 77 80 81 83 85 86 90 91 92 100 104 107 108 116 119 124 127 132 133 137 141 144 145 148 150 151 154 158 159 163 165 172 173 174 175 178 180 182 184 187 188 195 198 201 206 207 208 213 219 221 222 226 228 231 233 236 241 242 245 247 248 253 256 262 266 268 272 274 / 3165',
  ],
  javascript: `function segments(count, show) {
  const ticks = new Array(count + 1).fill(0);
  let length = 0;
  let found = 0;
  let out = "";
  while (found < count) {
    length++;
    let left = 0;
    let right = 1;
    while (right <= found && ticks[right] - ticks[left] !== length) {
      if (ticks[right] - ticks[left] < length) {
        right++;
      } else {
        left++;
      }
    }
    if (right > found) {
      ticks[found + 1] = ticks[found] + length;
      if (found < show) {
        if (found > 0) out += " ";
        out = \`\${out}\${length}\`;
      }
      found++;
    }
  }
  return \`\${out} / \${length}\`;
}`,
  python: `def segments(count, show):
    gaps = [0] * count
    answer = ""
    candidate = 0
    size = 0
    while size < count:
        candidate += 1
        total = 0
        start = 0
        end = 0
        while end < size and total != candidate:
            total += gaps[end]
            end += 1
            while total > candidate:
                total -= gaps[start]
                start += 1
        if total != candidate:
            gaps[size] = candidate
            size += 1
            if size <= show:
                if size > 1:
                    answer += " "
                answer = f"{answer}{candidate}"
    return f"{answer} / {candidate}"`,
  go: `func segments(count int, show int) string {
    marks := make([]int, count + 1)
    result := ""
    gap := 0
    for next := 1; next <= count; next++ {
        possible := 1
        for possible == 1 {
            gap++
            possible = 0
            first := 0
            for last := 1; last < next; last++ {
                for marks[last] - marks[first] > gap {
                    first++
                }
                if marks[last] - marks[first] == gap {
                    possible = 1
                    break
                }
            }
        }
        marks[next] = marks[next - 1] + gap
        if next <= show {
            if next != 1 {
                result += " "
            }
            result = fmt.Sprintf("%v%v", result, gap)
        }
    }
    return fmt.Sprintf("%v / %v", result, gap)
}`,
  rust: `fn segments(count: i64, show: i64) -> String {
    let mut intervals = vec![0; count as usize];
    let mut text = String::new();
    let mut n = 0;
    let mut length = 1;
    while n < count {
        let mut hi = n;
        let mut lo = n;
        let mut total = 0;
        while lo > 0 && total != length {
            lo -= 1;
            total += intervals[lo as usize];
            while total > length {
                hi -= 1;
                total -= intervals[hi as usize];
            }
        }
        if total < length {
            intervals[n as usize] = length;
            if n < show {
                if n != 0 {
                    text.push_str(" ");
                }
                text = format!("{}{}", text, length);
            }
            n += 1;
        }
        length += 1;
    }
    let finalgap = length - 1;
    format!("{} / {}", text, finalgap)
}`,
};
