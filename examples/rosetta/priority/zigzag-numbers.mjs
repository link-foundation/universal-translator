// Split a zigzag permutation at its maximum. It lies at an even position,
// and we can choose any subset of the other elements for the left side.
const counts = [1n, 1n];
for (let size = 2; size <= 30; size++) {
  let total = 0n;
  let choices = 1n;
  for (let left = 1; left < size; left++) {
    choices = (choices * BigInt(size - left)) / BigInt(left);
    if (left % 2 === 1) {
      total += choices * counts[left] * counts[size - 1 - left];
    }
  }
  counts.push(total);
}

// Filter complete permutations independently of prefix pruning.
function permutations(rest) {
  if (!rest.length) {
    return [[]];
  }
  return rest.flatMap((head) =>
    permutations(rest.filter((x) => x !== head)).map((tail) => [head, ...tail])
  );
}
const lengths = [1, 2, 3, 4, 5];
const lists = lengths.map((n) => {
  const values = permutations(lengths.slice(0, n)).filter((row) =>
    row.every((x, i) => !i || (i % 2 === 1 ? x > row[i - 1] : x < row[i - 1]))
  );
  if (BigInt(values.length) !== counts[n]) {
    throw new Error('Zigzag count mismatch');
  }
  return values.map((row) => row.join('')).join(' ');
});

// Entringer numbers count permutations by first element. The last column
// of each row is the total, computed as decimal digits to avoid rounding.
// Every result through n = 30 is at most 30!, which fits in 33 places.
export const zigzag = {
  pageid: 21269,
  revision: 420461,
  name: ['zigzags', 'alternating'],
  inputs: [...lengths.map((n) => [n]), ...counts.map((_, n) => [n])],
  callees: [
    ...lengths.map(() => 'zigzags'),
    ...counts.map(() => 'alternating'),
  ],
  expected: [...lists, ...counts.map(String)],
  javascript: `function zigzags(n) {
  const used = new Array(n + 1).fill(0);
  const digits = new Array(n).fill(0);
  let result = "";
  let pos = 0;
  while (pos >= 0) {
    digits[pos] += 1;
    const d = digits[pos];
    if (d > n) {
      digits[pos] = 0;
      pos--;
      if (pos >= 0) used[digits[pos]] = 0;
    } else if (used[d] === 0 && (pos === 0 || (pos % 2 === 1 && d > digits[pos - 1]) || (pos % 2 === 0 && d < digits[pos - 1]))) {
      if (pos + 1 === n) {
        if (result !== "") result += " ";
        for (let i = 0; i < n; i++) {
          const digit = digits[i];
          result = \`\${result}\${digit}\`;
        }
      } else {
        used[d] = 1;
        pos++;
      }
    }
  }
  return result;
}

function alternating(n) {
  const width = 33;
  const stride = (n + 1) * width;
  const rows = new Array(stride * 2).fill(0);
  rows[0] = 1;
  let base = 0;
  for (let i = 1; i <= n; i++) {
    const previous = base;
    base = stride - previous;
    rows[base] = 0;
    for (let j = 1; j <= i; j++) {
      const col = base + j * width;
      const opposite = previous + (i - j) * width;
      let carry = 0;
      for (let k = 0; k < width; k++) {
        const value = rows[col - width + k] + rows[opposite + k] + carry;
        rows[col + k] = value % 10;
        carry = Math.trunc(value / 10);
      }
    }
  }
  let out = "";
  let p = base + n * width + width - 1;
  while (p > base + n * width && rows[p] === 0) p--;
  while (p >= base + n * width) {
    const digit = rows[p];
    out = \`\${out}\${digit}\`;
    p--;
  }
  return out;
}`,
  python: `def zigzags(n):
    digits = [0] * n
    for i in range(n):
        digits[i] = i + 1
    out = ""
    more = 1
    while more == 1:
        valid = 1
        for j in range(1, n):
            if j % 2 == 1 and digits[j] < digits[j - 1]:
                valid = 0
            if j % 2 == 0 and digits[j] > digits[j - 1]:
                valid = 0
        if valid == 1:
            if out != "":
                out += " "
            for k in range(n):
                digit = digits[k]
                out = f"{out}{digit}"
        pivot = n - 2
        while pivot >= 0 and digits[pivot] > digits[pivot + 1]:
            pivot -= 1
        if pivot < 0:
            more = 0
        else:
            end = n - 1
            while digits[end] < digits[pivot]:
                end -= 1
            saved = digits[pivot]
            digits[pivot] = digits[end]
            digits[end] = saved
            left = pivot + 1
            right = n - 1
            while left < right:
                temp = digits[left]
                digits[left] = digits[right]
                digits[right] = temp
                left += 1
                right -= 1
    return out

def alternating(n):
    width = 33
    table = [0] * ((n + 1) * (n + 1) * width)
    table[0] = 1
    start = 0
    for r in range(1, n + 1):
        previous = start
        start += r * width
        for c in range(1, r + 1):
            carry = 0
            for d in range(width):
                index = start + c * width + d
                opposite = previous + (r - c) * width + d
                v = table[index - width] + table[opposite] + carry
                table[index] = v % 10
                carry = v // 10
    result = ""
    first = start + n * width
    for i in range(width):
        digit = table[first + width - i - 1]
        if digit > 0 or result != "":
            result = f"{result}{digit}"
    return result`,
  go: `func zigzags(n int) string {
    out := ""
    row := make([]int, n)
    index := 0
    for index >= 0 {
        row[index]++
        digit := row[index]
        if digit > n {
            row[index] = 0
            index--
        } else {
            ok := 1
            for j := 0; j < index; j++ {
                if row[j] == digit {
                    ok = 0
                }
            }
            if index > 0 {
                prior := row[index - 1]
                if (index % 2 == 0 && digit > prior) || (index % 2 == 1 && digit < prior) {
                    ok = 0
                }
            }
            if ok == 1 {
                if index + 1 == n {
                    if out != "" {
                        out += " "
                    }
                    for k := 0; k < n; k++ {
                        out = fmt.Sprintf("%v%v", out, row[k])
                    }
                } else {
                    index++
                }
            }
        }
    }
    return out
}

func alternating(n int) string {
    width := 33
    last := make([]int, (n + 1) * width)
    current := make([]int, (n + 1) * width)
    last[0] = 1
    for step := 1; step <= n; step++ {
        for j := 1; j <= step; j++ {
            carry := 0
            for t := 0; t < width; t++ {
                index := j * width + t
                carry += current[index - width] + last[(step - j) * width + t]
                current[index] = carry % 10
                carry = carry / 10
            }
        }
        for pos := 0; pos < (step + 1) * width; pos++ {
            last[pos] = current[pos]
        }
    }
    result := ""
    k := n * width + width - 1
    for last[k] == 0 && k > n * width {
        k--
    }
    for k >= n * width {
        digit := last[k]
        result = fmt.Sprintf("%v%v", result, digit)
        k--
    }
    return result
}`,
  rust: `fn zigzags(n: i64) -> String {
    let mut result = String::new();
    let mut digit = vec![0; (n + 1) as usize];
    let mut k = 1;
    while k > 0 {
        let d = digit[k as usize] + 1;
        if d > n {
            digit[k as usize] = 0;
            k -= 1;
        } else {
            digit[k as usize] = d;
            let mut allowed = 1;
            for j in 1..k {
                if digit[j as usize] == d {
                    allowed = 0;
                }
            }
            let prior = digit[(k - 1) as usize];
            if k % 2 == 0 && d < prior {
                allowed = 0;
            }
            if k > 1 && k % 2 == 1 && d > prior {
                allowed = 0;
            }
            if allowed == 1 {
                if k < n {
                    k += 1;
                } else {
                    if result != "" {
                        result.push_str(" ");
                    }
                    for i in 1..(n + 1) {
                        let value = digit[i as usize];
                        result = format!("{}{}", result, value);
                    }
                }
            }
        }
    }
    result
}

fn alternating(n: i64) -> String {
    let width = 33;
    let stride = width * (n + 1);
    let mut data = vec![0; (stride * 2) as usize];
    data[0] = 1;
    for i in 1..(n + 1) {
        let row = i % 2 * stride;
        data[row as usize] = 0;
        for col in 1..(i + 1) {
            let from = stride - row + (i - col) * width;
            let to = row + col * width;
            let mut carry = 0;
            for p in 0..width {
                let v = data[(from + p) as usize] + data[(to - width + p) as usize] + carry;
                carry = v / 10;
                data[(to + p) as usize] = v % 10;
            }
        }
    }
    let base = n % 2 * stride + n * width;
    let mut result = String::new();
    let mut k = width;
    while k > 0 {
        k -= 1;
        let digit = data[(base + k) as usize];
        if digit != 0 || result != "" {
            result = format!("{}{}", result, digit);
        }
    }
    result
}`,
};
