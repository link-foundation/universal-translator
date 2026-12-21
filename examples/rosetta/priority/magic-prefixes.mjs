// Expand whole BigInts breadth-first. The programs use digit-by-digit
// modular reduction and a depth-first search with explicit backtracking.
function catalog() {
  let current = [0n],
    largest = 0n;
  const counts = [],
    special = [];
  for (let n = 1; current.length; n++) {
    const children = [];
    for (const v of current) {
      if (n > 1 && v === 0n) {
        continue;
      }
      for (let d = 0n; d < 10n; d++) {
        const next = v * 10n + d;
        if (next % BigInt(n) === 0n) {
          children.push(next);
        }
      }
    }
    if (!children.length) {
      break;
    }
    counts.push(children.length);
    largest = children.at(-1);
    if (n === 9 || n === 10) {
      const sorted = n === 9 ? '123456789' : '0123456789';
      special.push(
        ...children.filter((v) => [...String(v)].sort().join('') === sorted)
      );
    }
    current = children;
  }
  return [
    counts.reduce((a, b) => a + b),
    largest,
    counts.join(' '),
    ...special,
  ].join('\n');
}
const magic = {
  pageid: 18409,
  revision: 417444,
  name: 'magic',
  inputs: [[64]],
  expected: [catalog()],
  javascript: `function magic(capacity) {
  const digits = new Array(capacity).fill(0);
  const counts = new Array(capacity).fill(0);
  const best = new Array(capacity).fill(0);
  digits[1] = 1;
  counts[1] = 1;
  let total = 1;
  let longest = 1;
  let depth = 1;
  let special = "";
  while (depth > 0) {
    if (digits[depth] === 10) {
      depth--;
      digits[depth]++;
    } else {
      let rem = 0;
      for (let i = 1; i < depth + 1; i++) rem = (rem * 10 + digits[i]) % depth;
      if (rem !== 0) {
        digits[depth]++;
      } else {
        total++;
        counts[depth]++;
        if (depth >= longest) {
          longest = depth;
          for (let j = 1; j < depth + 1; j++) best[j] = digits[j];
        }
        if (depth === 9 || depth === 10) {
          const seen = new Array(10).fill(0);
          let valid = 1;
          let number = "";
          for (let k = 1; k < depth + 1; k++) {
            const d = digits[k];
            if (seen[d] > 0 || (depth === 9 && d === 0)) valid = 0;
            seen[d] = 1;
            number = \`\${number}\${d}\`;
          }
          if (valid === 1) special = \`\${special}\\n\${number}\`;
        }
        depth++;
        if (depth >= capacity) return "capacity exceeded";
        digits[depth] = 0;
      }
    }
  }
  let out = \`\${total}\\n\`;
  for (let a = 1; a < longest + 1; a++) {
    const digit = best[a];
    out = \`\${out}\${digit}\`;
  }
  out += "\\n";
  for (let b = 1; b < longest + 1; b++) {
    if (b > 1) out += " ";
    const size = counts[b];
    out = \`\${out}\${size}\`;
  }
  out += special;
  return out;
}`,
  python: `def magic(capacity):
    digits = [0] * capacity
    counts = [0] * capacity
    best = [0] * capacity
    digits[1] = 1
    counts[1] = 1
    total = 1
    longest = 1
    depth = 1
    special = ""
    while depth > 0:
        if digits[depth] == 10:
            depth -= 1
            digits[depth] += 1
        else:
            rem = 0
            for i in range(1, depth + 1):
                rem = (rem * 10 + digits[i]) % depth
            if rem != 0:
                digits[depth] += 1
            else:
                total += 1
                counts[depth] += 1
                if depth >= longest:
                    longest = depth
                    for j in range(1, depth + 1):
                        best[j] = digits[j]
                if depth == 9 or depth == 10:
                    seen = [0] * 10
                    valid = 1
                    number = ""
                    for k in range(1, depth + 1):
                        d = digits[k]
                        if seen[d] > 0 or (depth == 9 and d == 0):
                            valid = 0
                        seen[d] = 1
                        number = f"{number}{d}"
                    if valid == 1:
                        special = f"{special}\\n{number}"
                depth += 1
                if depth >= capacity:
                    return "capacity exceeded"
                digits[depth] = 0
    out = f"{total}\\n"
    for a in range(1, longest + 1):
        digit = best[a]
        out = f"{out}{digit}"
    out += "\\n"
    for b in range(1, longest + 1):
        if b > 1:
            out += " "
        size = counts[b]
        out = f"{out}{size}"
    out += special
    return out`,
  go: `func magic(capacity int) string {
  digits := make([]int, capacity)
  counts := make([]int, capacity)
  best := make([]int, capacity)
  digits[1] = 1
  counts[1] = 1
  total := 1
  longest := 1
  depth := 1
  special := ""
  for depth > 0 {
    if digits[depth] == 10 {
      depth--
      digits[depth]++
    } else {
      rem := 0
      for i := 1; i < depth + 1; i++ { rem = (rem * 10 + digits[i]) % depth }
      if rem != 0 {
        digits[depth]++
      } else {
        total++
        counts[depth]++
        if depth >= longest {
          longest = depth
          for j := 1; j < depth + 1; j++ { best[j] = digits[j] }
        }
        if depth == 9 || depth == 10 {
          seen := make([]int, 10)
          valid := 1
          number := ""
          for k := 1; k < depth + 1; k++ {
            d := digits[k]
            if seen[d] > 0 || (depth == 9 && d == 0) { valid = 0 }
            seen[d] = 1
            number = fmt.Sprintf("%v%v", number, d)
          }
          if valid == 1 { special = fmt.Sprintf("%v\\n%v", special, number) }
        }
        depth++
        if depth >= capacity { return "capacity exceeded" }
        digits[depth] = 0
      }
    }
  }
  out := fmt.Sprintf("%v\\n", total)
  for a := 1; a < longest + 1; a++ {
    digit := best[a]
    out = fmt.Sprintf("%v%v", out, digit)
  }
  out += "\\n"
  for b := 1; b < longest + 1; b++ {
    if b > 1 { out += " " }
    size := counts[b]
    out = fmt.Sprintf("%v%v", out, size)
  }
  out += special
  return out
}`,
  rust: `fn magic(capacity: i64) -> String {
  let mut digits = vec![0; capacity as usize];
  let mut counts = vec![0; capacity as usize];
  let mut best = vec![0; capacity as usize];
  digits[1] = 1;
  counts[1] = 1;
  let mut total = 1;
  let mut longest = 1;
  let mut depth = 1;
  let mut special = String::new();
  while depth > 0 {
    if digits[depth as usize] == 10 {
      depth -= 1;
      digits[depth as usize] += 1;
    } else {
      let mut rem = 0;
      for i in 1..depth + 1 {
        rem = (rem * 10 + digits[i as usize]) % depth;
      }
      if rem != 0 {
        digits[depth as usize] += 1;
      } else {
        total += 1;
        counts[depth as usize] += 1;
        if depth >= longest {
          longest = depth;
          for j in 1..depth + 1 { best[j as usize] = digits[j as usize]; }
        }
        if depth == 9 || depth == 10 {
          let mut seen = vec![0; 10];
          let mut valid = 1;
          let mut number = String::new();
          for k in 1..depth + 1 {
            let d = digits[k as usize];
            if seen[d as usize] > 0 || (depth == 9 && d == 0) { valid = 0; }
            seen[d as usize] = 1;
            number = format!("{}{}", number, d);
          }
          if valid == 1 { special = format!("{}\\n{}", special, number); }
        }
        depth += 1;
        if depth >= capacity { return String::from("capacity exceeded"); }
        digits[depth as usize] = 0;
      }
    }
  }
  let mut out = format!("{}\\n", total);
  for a in 1..longest + 1 {
    let digit = best[a as usize];
    out = format!("{}{}", out, digit);
  }
  out.push_str("\\n");
  for b in 1..longest + 1 {
    if b > 1 { out.push_str(" "); }
    let size = counts[b as usize];
    out = format!("{}{}", out, size);
  }
  out.push_str(&special);
  out
}`,
};
export const magicPrefixes = [magic];
