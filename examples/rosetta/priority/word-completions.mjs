import { withText } from './strings.mjs';
// This local English dictionary includes the four published suggestions,
// distractors and shorter words. No system dictionaries are consulted.
// Report normalized Levenshtein similarity rounded to 0.01 percent.
// Check the single-row update with memoized recursive suffix distances.
const dictionary = [
  'cat',
  'coat',
  'compaction',
  'comparison',
  'completion',
  'completions',
  'complexion',
  'composition',
  'computation',
  'computer',
  'cook',
  'cookie',
  'coot',
  'cut',
  'letter',
  'letters',
  'sitter',
  'writer',
];
function suggestions([input, words, threshold]) {
  const results = [];
  for (const word of words) {
    const memo = new Map();
    function cost(a, b) {
      if (!a || !b) {
        return a.length + b.length;
      }
      const key = `${a.length},${b.length}`;
      if (!memo.has(key)) {
        memo.set(
          key,
          Math.min(
            cost(a.slice(1), b) + 1,
            cost(a, b.slice(1)) + 1,
            cost(a.slice(1), b.slice(1)) + Number(a[0] !== b[0])
          )
        );
      }
      return memo.get(key);
    }
    const score =
      100 * (1 - cost(input, word) / Math.max(input.length, word.length));
    if (score >= threshold) {
      results.push(`${word} ${score.toFixed(2)}%`);
    }
  }
  return results.join(', ');
}
const inputs = [
  ['complition', dictionary, 80],
  ['computer', dictionary, 80],
  ['lett', dictionary, 50],
  ['cot', dictionary, 60],
  ['cooks', dictionary, 50],
  ['', dictionary, 80],
  ['x', [], 25],
];
const complete = withText({
  pageid: 12990,
  revision: 420903,
  inputs,
  textLists: true,
  expected: inputs.map(suggestions),
  name: `suggest`,
  javascript: `function suggest(query, words, threshold) {
  let out = "";
  const n = ut_scalar_length(query);
  const count = words.length;
  for (let w = 0; w < count; w++) {
    const m = ut_scalar_length(words[w]);
    const costs = new Array(m + 1).fill(0);
    for (let col = 0; col < m + 1; col++) {
      costs[col] = col;
    }
    for (let i = 1; i < n + 1; i++) {
      let corner = costs[0];
      costs[0] = i;
      const x = ut_scalar_at(query, i - 1);
      for (let j = 1; j < m + 1; j++) {
        const y = ut_scalar_at(words[w], j - 1);
        let best = corner;
        if (ut_scalar_compare(x, y) !== 0) {
          best += 1;
        }
        if (best > costs[j] + 1) {
          best = costs[j] + 1;
        }
        if (best > costs[j - 1] + 1) {
          best = costs[j - 1] + 1;
        }
        corner = costs[j];
        costs[j] = best;
      }
    }
    let span = n;
    if (m > n) {
      span = m;
    }
    const same = span - costs[m];
    if (span > 0 && same * 100 >= threshold * span) {
      const half = Math.floor(span / 2);
      const score = Math.floor((same * 10000 + half) / span);
      const whole = Math.floor(score / 100);
      const fraction = score % 100;
      if (out !== "") {
        out += ", ";
      }
      out += words[w];
      out += " ";
      out = \`\${out}\${whole}\`;
      out += ".";
      if (fraction < 10) {
        out += "0";
      }
      out = \`\${out}\${fraction}\`;
      out += "%";
    }
  }
  return out;
}`,
  python: `def suggest(query, words, threshold):
    out = ""
    n = ut_scalar_length(query)
    count = len(words)
    for w in range(0, count):
        m = ut_scalar_length(words[w])
        costs = [0] * (m + 1)
        for col in range(0, m + 1):
            costs[col] = col
        for i in range(1, n + 1):
            corner = costs[0]
            costs[0] = i
            x = ut_scalar_at(query, i - 1)
            for j in range(1, m + 1):
                y = ut_scalar_at(words[w], j - 1)
                best = corner
                if ut_scalar_compare(x, y) != 0:
                    best += 1
                if best > costs[j] + 1:
                    best = costs[j] + 1
                if best > costs[j - 1] + 1:
                    best = costs[j - 1] + 1
                corner = costs[j]
                costs[j] = best
        span = n
        if m > n:
            span = m
        same = span - costs[m]
        if span > 0 and same * 100 >= threshold * span:
            half = span // 2
            score = (same * 10000 + half) // span
            whole = score // 100
            fraction = score % 100
            if out != "":
                out += ", "
            out += words[w]
            out += " "
            out = f"{out}{whole}"
            out += "."
            if fraction < 10:
                out += "0"
            out = f"{out}{fraction}"
            out += "%"
    return out`,
  go: `func suggest(query string, words []string, threshold int) string {
  out := ""
  n := ut_scalar_length(query)
  count := len(words)
  for w := 0; w < count; w++ {
    m := ut_scalar_length(words[w])
    costs := make([]int, m + 1)
    for col := 0; col < m + 1; col++ {
      costs[col] = col
    }
    for i := 1; i < n + 1; i++ {
      corner := costs[0]
      costs[0] = i
      x := ut_scalar_at(query, i - 1)
      for j := 1; j < m + 1; j++ {
        y := ut_scalar_at(words[w], j - 1)
        best := corner
        if ut_scalar_compare(x, y) != 0 {
          best += 1
        }
        if best > costs[j] + 1 {
          best = costs[j] + 1
        }
        if best > costs[j - 1] + 1 {
          best = costs[j - 1] + 1
        }
        corner = costs[j]
        costs[j] = best
      }
    }
    span := n
    if m > n {
      span = m
    }
    same := span - costs[m]
    if span > 0 && same * 100 >= threshold * span {
      half := span / 2
      score := (same * 10000 + half) / span
      whole := score / 100
      fraction := score % 100
      if out != "" {
        out += ", "
      }
      out += words[w]
      out += " "
      out = fmt.Sprintf("%v%v", out, whole)
      out += "."
      if fraction < 10 {
        out += "0"
      }
      out = fmt.Sprintf("%v%v", out, fraction)
      out += "%"
    }
  }
  return out
}`,
  rust: `fn suggest(query: &str, words: Vec<String>, threshold: i64) -> String {
  let mut out = String::new();
  let n = ut_scalar_length(query);
  let count = words.len() as i64;
  for w in 0..count {
    let m = ut_scalar_length(&words[(w) as usize]);
    let mut costs = vec![0; (m + 1) as usize];
    for col in 0..m + 1 {
      costs[(col) as usize] = col;
    }
    for i in 1..n + 1 {
      let mut corner = costs[(0) as usize];
      costs[(0) as usize] = i;
      let x = ut_scalar_at(query, i - 1);
      for j in 1..m + 1 {
        let y = ut_scalar_at(&words[(w) as usize], j - 1);
        let mut best = corner;
        if ut_scalar_compare(&x, &y) != 0 {
          best += 1;
        }
        if best > costs[(j) as usize] + 1 {
          best = costs[(j) as usize] + 1;
        }
        if best > costs[(j - 1) as usize] + 1 {
          best = costs[(j - 1) as usize] + 1;
        }
        corner = costs[(j) as usize];
        costs[(j) as usize] = best;
      }
    }
    let mut span = n;
    if m > n {
      span = m;
    }
    let same = span - costs[(m) as usize];
    if span > 0 && same * 100 >= threshold * span {
      let half = span / 2;
      let score = (same * 10000 + half) / span;
      let whole = score / 100;
      let fraction = score % 100;
      if out != "" {
        out.push_str(", ");
      }
      out.push_str(&words[w as usize]);
      out.push_str(" ");
      out = format!("{}{}", out, whole);
      out.push_str(".");
      if fraction < 10 {
        out.push_str("0");
      }
      out = format!("{}{}", out, fraction);
      out.push_str("%");
    }
  }
  return out;
}`,
});
export const wordCompletions = [complete];
