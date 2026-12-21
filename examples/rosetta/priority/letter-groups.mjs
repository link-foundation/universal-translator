import { withText } from './strings.mjs';
// For letter inputs, distance in this contiguous scalar range is
// the difference in character codes. Distinct groups are distinct
// strings read left to right. Ignore repeated index choices that
// spell the same sequence. Check against exhaustive subsequences.
const letters = Array.from({ length: 58 }, (_, i) =>
  String.fromCodePoint(i + 65)
).join('');
const words = ['riOtjuoq', 'wjtiOxtj', 'akwercjoeiJ', 'Weej', 'Aek', 'jjgja'];
function compatible(a, b) {
  const gap = Math.abs(a.codePointAt(0) - b.codePointAt(0));
  for (let d = 2; d * d <= gap; d++) {
    if (gap % d === 0) {
      return false;
    }
  }
  return gap > 1;
}
function reference([word, , width]) {
  const matches = new Set();
  function visit(prefix, i) {
    if (prefix.length >= 2 && (!width || prefix.length === width)) {
      matches.add(prefix);
    }
    if (i < word.length) {
      if ([...prefix].every((c) => compatible(c, word[i]))) {
        visit(prefix + word[i], i + 1);
      }
      visit(prefix, i + 1);
    }
  }
  visit('', 0);
  return width ? ([...matches][0] ?? 'Not found.') : String(matches.size);
}
const sources = withText({
  name: `groups`,
  javascript: `function groups(text, letters, width) {
  const n = ut_scalar_length(text);
  const span = ut_scalar_length(letters);
  const codes = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const ch = ut_scalar_at(text, i);
    for (let j = 0; j < span; j++) {
      if (ut_scalar_compare(ch, ut_scalar_at(letters, j)) === 0) {
        codes[i] = j;
      }
    }
  }
  const chosen = new Array(n + 1).fill(0);
  const next = new Array(n + 1).fill(0);
  let count = 0;
  let depth = 0;
  let out = "";
  while (depth >= 0) {
    const index = next[depth];
    if (index === n) {
      depth -= 1;
    } else {
      next[depth] += 1;
      let start = 0;
      if (depth > 0) {
        start = chosen[depth - 1] + 1;
      }
      let ok = 1;
      for (let k = start; k < index; k++) {
        if (codes[k] === codes[index]) {
          ok = 0;
        }
      }
      for (let r = 0; r < depth; r++) {
        const other = chosen[r];
        let gap = codes[index] - codes[other];
        if (gap < 0) {
          gap = 0 - gap;
        }
        if (gap < 2) {
          ok = 0;
        }
        let divisor = 2;
        while (divisor * divisor <= gap) {
          if (gap % divisor === 0) {
            ok = 0;
          }
          divisor += 1;
        }
      }
      if (ok === 1) {
        chosen[depth] = index;
        depth += 1;
        next[depth] = index + 1;
        if (depth >= 2) {
          count += 1;
        }
        if (depth === width) {
          for (let pos = 0; pos < depth; pos++) {
            const offset = chosen[pos];
            out += ut_scalar_at(text, offset);
          }
          return out;
        }
      }
    }
  }
  if (width === 0) {
    out = \`\${out}\${count}\`;
  } else {
    out += "Not found.";
  }
  return out;
}`,
  python: `def groups(text, letters, width):
    n = ut_scalar_length(text)
    span = ut_scalar_length(letters)
    codes = [0] * (n)
    for i in range(0, n):
        ch = ut_scalar_at(text, i)
        for j in range(0, span):
            if ut_scalar_compare(ch, ut_scalar_at(letters, j)) == 0:
                codes[i] = j
    chosen = [0] * (n + 1)
    next = [0] * (n + 1)
    count = 0
    depth = 0
    out = ""
    while depth >= 0:
        index = next[depth]
        if index == n:
            depth -= 1
        else:
            next[depth] += 1
            start = 0
            if depth > 0:
                start = chosen[depth - 1] + 1
            ok = 1
            for k in range(start, index):
                if codes[k] == codes[index]:
                    ok = 0
            for r in range(0, depth):
                other = chosen[r]
                gap = codes[index] - codes[other]
                if gap < 0:
                    gap = 0 - gap
                if gap < 2:
                    ok = 0
                divisor = 2
                while divisor * divisor <= gap:
                    if gap % divisor == 0:
                        ok = 0
                    divisor += 1
            if ok == 1:
                chosen[depth] = index
                depth += 1
                next[depth] = index + 1
                if depth >= 2:
                    count += 1
                if depth == width:
                    for pos in range(0, depth):
                        offset = chosen[pos]
                        out += ut_scalar_at(text, offset)
                    return out
    if width == 0:
        out = f"{out}{count}"
    else:
        out += "Not found."
    return out`,
  go: `func groups(text string, letters string, width int) string {
  n := ut_scalar_length(text)
  span := ut_scalar_length(letters)
  codes := make([]int, n)
  for i := 0; i < n; i++ {
    ch := ut_scalar_at(text, i)
    for j := 0; j < span; j++ {
      if ut_scalar_compare(ch, ut_scalar_at(letters, j)) == 0 {
        codes[i] = j
      }
    }
  }
  chosen := make([]int, n + 1)
  next := make([]int, n + 1)
  count := 0
  depth := 0
  out := ""
  for depth >= 0 {
    index := next[depth]
    if index == n {
      depth -= 1
    } else {
      next[depth] += 1
      start := 0
      if depth > 0 {
        start = chosen[depth - 1] + 1
      }
      ok := 1
      for k := start; k < index; k++ {
        if codes[k] == codes[index] {
          ok = 0
        }
      }
      for r := 0; r < depth; r++ {
        other := chosen[r]
        gap := codes[index] - codes[other]
        if gap < 0 {
          gap = 0 - gap
        }
        if gap < 2 {
          ok = 0
        }
        divisor := 2
        for divisor * divisor <= gap {
          if gap % divisor == 0 {
            ok = 0
          }
          divisor += 1
        }
      }
      if ok == 1 {
        chosen[depth] = index
        depth += 1
        next[depth] = index + 1
        if depth >= 2 {
          count += 1
        }
        if depth == width {
          for pos := 0; pos < depth; pos++ {
            offset := chosen[pos]
            out += ut_scalar_at(text, offset)
          }
          return out
        }
      }
    }
  }
  if width == 0 {
    out = fmt.Sprintf("%v%v", out, count)
  } else {
    out += "Not found."
  }
  return out
}`,
  rust: `fn groups(text: &str, letters: &str, width: i64) -> String {
  let n = ut_scalar_length(text);
  let span = ut_scalar_length(letters);
  let mut codes = vec![0; (n) as usize];
  for i in 0..n {
    let ch = ut_scalar_at(text, i);
    for j in 0..span {
      if ut_scalar_compare(&ch, &ut_scalar_at(letters, j)) == 0 {
        codes[(i) as usize] = j;
      }
    }
  }
  let mut chosen = vec![0; (n + 1) as usize];
  let mut next = vec![0; (n + 1) as usize];
  let mut count = 0;
  let mut depth = 0;
  let mut out = String::new();
  while depth >= 0 {
    let index = next[(depth) as usize];
    if index == n {
      depth -= 1;
    } else {
      next[(depth) as usize] += 1;
      let mut start = 0;
      if depth > 0 {
        start = chosen[(depth - 1) as usize] + 1;
      }
      let mut ok = 1;
      for k in start..index {
        if codes[(k) as usize] == codes[(index) as usize] {
          ok = 0;
        }
      }
      for r in 0..depth {
        let other = chosen[(r) as usize];
        let mut gap = codes[(index) as usize] - codes[(other) as usize];
        if gap < 0 {
          gap = 0 - gap;
        }
        if gap < 2 {
          ok = 0;
        }
        let mut divisor = 2;
        while divisor * divisor <= gap {
          if gap % divisor == 0 {
            ok = 0;
          }
          divisor += 1;
        }
      }
      if ok == 1 {
        chosen[(depth) as usize] = index;
        depth += 1;
        next[(depth) as usize] = index + 1;
        if depth >= 2 {
          count += 1;
        }
        if depth == width {
          for pos in 0..depth {
            let offset = chosen[(pos) as usize];
            out.push_str(&ut_scalar_at(text, offset));
          }
          return out;
        }
      }
    }
  }
  if width == 0 {
    out = format!("{}{}", out, count);
  } else {
    out.push_str("Not found.");
  }
  return out;
}`,
});
const selection = words.flatMap((word) => [
  [word, letters, 3],
  [word, letters, 2],
]);
const cases = [...words, '', 'A', 'aaaa', 'acac', 'acfh', 'rto', 'rortto'].map(
  (word) => [word, letters, 0]
);
const first = {
  pageid: 21357,
  revision: 420878,
  ...sources,
  inputs: selection,
  expected: selection.map(reference),
};
const counting = {
  pageid: 21361,
  revision: 420879,
  ...sources,
  inputs: cases,
  expected: cases.map(reference),
};
export const letterGroups = [first, counting];
