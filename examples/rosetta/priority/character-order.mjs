import { withText } from './strings.mjs';

// Compare digit counts before lexicographic order to avoid overflowing
// a native integer on long components. Preserve the input on equal keys.
const prefix = '1.3.6.1.4.1.';
const cases = [
  [
    '11.2.17.19.3.4.0.10',
    '11.2.17.5.2.0.79',
    '11.2.17.19.3.4.0.4',
    '11150.3.4.0.1',
    '11.2.17.19.3.4.0.1',
    '11150.3.4.0',
  ].map((x) => prefix + x),
  ['1.10', '1.2', '1', '1.02', '1.0', '1.2.3', '1.2.0', '2'],
  ['1.100000000000000000000', '1.99', '1.90000000000000000000'],
  [],
  ['0'],
];
function numericOrder(left, right) {
  const a = left.split('.').map(BigInt),
    b = right.split('.').map(BigInt);
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      return a[i] < b[i] ? -1 : 1;
    }
  }
  return a.length - b.length;
}
const identifiers = withText({
  pageid: 11320,
  revision: 416038,
  name: 'identifiers',
  textLists: true,
  inputs: cases.map((v) => [v]),
  expected: cases.map((v) => [...v].sort(numericOrder).join(' ')),
  javascript: `function identifiers(items) {
  const n = items.length;
  const order = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    let j = i;
    while (j > 0) {
      const a = items[order[j - 1]];
      const b = items[i];
      let x = 0;
      let y = 0;
      let diff = 0;
      while (diff === 0 && x < ut_scalar_length(a) && y < ut_scalar_length(b)) {
        while (x < ut_scalar_length(a) && ut_scalar_at(a, x) === "0") {
          x++;
        }
        while (y < ut_scalar_length(b) && ut_scalar_at(b, y) === "0") {
          y++;
        }
        const start = x;
        const begin = y;
        while (x < ut_scalar_length(a) && ut_scalar_at(a, x) !== ".") {
          x++;
        }
        while (y < ut_scalar_length(b) && ut_scalar_at(b, y) !== ".") {
          y++;
        }
        diff = x - start - (y - begin);
        if (diff === 0) {
          diff = ut_scalar_compare(ut_scalar_slice(a, start, x), ut_scalar_slice(b, begin, y));
        }
        x++;
        y++;
      }
      if (diff > 0 || (diff === 0 && x < ut_scalar_length(a))) {
        order[j] = order[j - 1];
        order[j - 1] = i;
        j--;
      } else {
        j = 0;
      }
    }
  }
  let result = "";
  for (let k = 0; k < n; k++) {
    if (k > 0) {
      result += " ";
    }
    result += items[order[k]];
  }
  return result;
}`,
  python: `def identifiers(items):
    n = len(items)
    order = [0] * n
    for i in range(n):
        order[i] = i
    out = ""
    for k in range(n):
        j = n - 1
        while j > k:
            a = items[order[j - 1]]
            b = items[order[j]]
            p = 0
            q = 0
            cmp = 0
            while p < ut_scalar_length(a) and q < ut_scalar_length(b) and cmp == 0:
                x = p
                y = q
                while p < ut_scalar_length(a) and ut_scalar_at(a, p) != ".":
                    p += 1
                while q < ut_scalar_length(b) and ut_scalar_at(b, q) != ".":
                    q += 1
                while x < p and ut_scalar_at(a, x) == "0":
                    x += 1
                while y < q and ut_scalar_at(b, y) == "0":
                    y += 1
                cmp = (p - x) - (q - y)
                if cmp == 0:
                    cmp = ut_scalar_compare(ut_scalar_slice(a, x, p), ut_scalar_slice(b, y, q))
                p += 1
                q += 1
            if cmp > 0 or (cmp == 0 and p < ut_scalar_length(a)):
                old = order[j]
                order[j] = order[j - 1]
                order[j - 1] = old
            j -= 1
        if k > 0:
            out += " "
        out += items[order[k]]
    return out`,
  go: `func identifiers(items []string) string {
    n := len(items)
    order := make([]int, n)
    for i := 0; i < n; i++ {
        order[i] = i
    }
    for end := n - 1; end > 0; end-- {
        for j := 0; j < end; j++ {
            left := items[order[j]]
            right := items[order[j + 1]]
            m := ut_scalar_length(left)
            r := ut_scalar_length(right)
            p := 0
            q := 0
            diff := 0
            for diff == 0 && p < m && q < r {
                for p < m && ut_scalar_at(left, p) == "0" {
                    p++
                }
                for q < r && ut_scalar_at(right, q) == "0" {
                    q++
                }
                x := p
                y := q
                for p < m && ut_scalar_at(left, p) != "." {
                    p++
                }
                for q < r && ut_scalar_at(right, q) != "." {
                    q++
                }
                diff = p - x - (q - y)
                if diff == 0 {
                    diff = ut_scalar_compare(ut_scalar_slice(left, x, p), ut_scalar_slice(right, y, q))
                }
                p++
                q++
            }
            if diff > 0 || (diff == 0 && p < m) {
                prior := order[j]
                order[j] = order[j + 1]
                order[j + 1] = prior
            }
        }
    }
    output := ""
    for k := 0; k < n; k++ {
        if k > 0 {
            output += " "
        }
        output += items[order[k]]
    }
    return output
}`,
  rust: `fn identifiers(items: Vec<String>) -> String {
    let n = items.len() as i64;
    let mut order = vec![0; n as usize];
    for i in 0..n {
        order[i as usize] = i;
        let mut j = i;
        while j > 0 {
            let a = order[(j - 1) as usize];
            let m = ut_scalar_length(&items[a as usize]);
            let r = ut_scalar_length(&items[i as usize]);
            let mut p = 0;
            let mut q = 0;
            let mut diff = 0;
            while diff == 0 && p < m && q < r {
                let mut x = p;
                let mut y = q;
                while p < m && ut_scalar_at(&items[a as usize], p) != "." {
                    p += 1;
                }
                while q < r && ut_scalar_at(&items[i as usize], q) != "." {
                    q += 1;
                }
                while x < p && ut_scalar_at(&items[a as usize], x) == "0" {
                    x += 1;
                }
                while y < q && ut_scalar_at(&items[i as usize], y) == "0" {
                    y += 1;
                }
                diff = p - x - (q - y);
                if diff == 0 {
                    diff = ut_scalar_compare(&ut_scalar_slice(&items[a as usize], x, p), &ut_scalar_slice(&items[i as usize], y, q));
                }
                p += 1;
                q += 1;
            }
            if diff > 0 || (diff == 0 && p < m) {
                order[j as usize] = a;
                j -= 1;
                order[j as usize] = i;
            } else {
                j = 0;
            }
        }
    }
    let mut result = String::new();
    for k in 0..n {
        if k > 0 {
            result.push_str(" ");
        }
        let index = order[k as usize];
        result.push_str(&items[index as usize]);
    }
    return result;
}`,
});

// Rotate the stably sorted positions by the largest multiplicity.
// With m copies of a character and n-m other positions available,
// at least max(0, 2m-n) positions must retain their original value.
const pairs = [
  ['abracadabra', 'brabacadaar'],
  ['seesaw', 'wssaee'],
  ['elk', 'kel'],
  ['grrrrrr', 'rgrrrrr'],
  ['up', 'pu'],
  ['a', 'a'],
  ['tree', 'eert'],
  ['🐈x🐈x', 'x🐈x🐈'],
  ['', ''],
  ['aaa', 'aaa'],
];
const shuffle = withText({
  pageid: 6436,
  revision: 417147,
  name: 'shuffle',
  inputs: pairs.map(([s]) => [s]),
  expected: pairs.map(([s, t]) => {
    const a = [...s],
      b = [...t];
    const m = Math.max(0, ...a.map((c) => a.filter((ch) => ch === c).length));
    const score = a.filter((c, i) => b[i] === c).length;
    if (
      [...a].sort().join('') !== [...b].sort().join('') ||
      score !== Math.max(0, 2 * m - a.length)
    ) {
      throw new Error('Shuffle is not optimal');
    }
    return `${s}, ${t}, (${score})`;
  }),
  javascript: `function shuffle(text) {
  const n = ut_scalar_length(text);
  const order = new Array(n).fill(0);
  const rank = new Array(n).fill(0);
  let shift = 0;
  for (let i = 0; i < n; i++) {
    let count = 0;
    let pos = 0;
    for (let j = 0; j < n; j++) {
      const diff = ut_scalar_compare(ut_scalar_at(text, j), ut_scalar_at(text, i));
      if (diff === 0) {
        count++;
      }
      if (diff < 0 || (diff === 0 && j < i)) {
        pos++;
      }
    }
    if (count > shift) {
      shift = count;
    }
    order[pos] = i;
    rank[i] = pos;
  }
  let out = "";
  let score = 0;
  for (let k = 0; k < n; k++) {
    const ch = ut_scalar_at(text, order[(rank[k] + shift) % n]);
    out += ch;
    if (ch === ut_scalar_at(text, k)) {
      score++;
    }
  }
  return \`\${text}, \${out}, (\${score})\`;
}`,
  python: `def shuffle(text):
    n = ut_scalar_length(text)
    order = [0] * n
    for i in range(n):
        pos = i
        while pos > 0 and ut_scalar_compare(ut_scalar_at(text, order[pos - 1]), ut_scalar_at(text, i)) > 0:
            order[pos] = order[pos - 1]
            pos -= 1
        order[pos] = i
    run = 0
    shift = 0
    for j in range(n):
        if j == 0 or ut_scalar_at(text, order[j]) != ut_scalar_at(text, order[j - 1]):
            run = 0
        run += 1
        if run > shift:
            shift = run
    source = [0] * n
    for k in range(n):
        source[order[k]] = order[(k + shift) % n]
    result = ""
    score = 0
    for p in range(n):
        c = ut_scalar_at(text, source[p])
        if c == ut_scalar_at(text, p):
            score += 1
        result += c
    return f"{text}, {result}, ({score})"`,
  go: `func shuffle(text string) string {
    n := ut_scalar_length(text)
    order := make([]int, n)
    source := make([]int, n)
    shift := 0
    for i := 0; i < n; i++ {
        c := ut_scalar_at(text, i)
        count := 0
        index := 0
        for j := 0; j < n; j++ {
            diff := ut_scalar_compare(c, ut_scalar_at(text, j))
            if diff == 0 {
                count++
            }
            if diff > 0 || (diff == 0 && i > j) {
                index++
            }
        }
        order[index] = i
        if count > shift {
            shift = count
        }
    }
    for k := 0; k < n; k++ {
        source[order[k]] = order[(k + shift) % n]
    }
    output := ""
    score := 0
    for p := 0; p < n; p++ {
        letter := ut_scalar_at(text, source[p])
        if letter == ut_scalar_at(text, p) {
            score++
        }
        output += letter
    }
    return fmt.Sprintf("%v, %v, (%v)", text, output, score)
}`,
  rust: `fn shuffle(text: &str) -> String {
    let n = ut_scalar_length(text);
    let mut order = vec![0; n as usize];
    for i in 0..n {
        let c = ut_scalar_at(text, i);
        let mut j = i;
        while j > 0 && ut_scalar_compare(&c, &ut_scalar_at(text, order[(j - 1) as usize])) < 0 {
            order[j as usize] = order[(j - 1) as usize];
            j -= 1;
        }
        order[j as usize] = i;
    }
    let mut shift = 0;
    let mut run = 0;
    for k in 0..n {
        if k == 0 || ut_scalar_at(text, order[k as usize]) != ut_scalar_at(text, order[(k - 1) as usize]) {
            run = 0;
        }
        run += 1;
        if shift < run {
            shift = run;
        }
    }
    let mut source = vec![0; n as usize];
    for p in 0..n {
        let dest = order[p as usize];
        source[dest as usize] = order[((p + shift) % n) as usize];
    }
    let mut out = String::new();
    let mut score = 0;
    for t in 0..n {
        let letter = ut_scalar_at(text, source[t as usize]);
        if letter == ut_scalar_at(text, t) {
            score += 1;
        }
        out.push_str(&letter);
    }
    return format!("{}, {}, ({})", text, out, score);
}`,
});

// ASCII case-insensitive matching, with literal punctuation and optional
// multi-part extensions. Match the entire suffix including its leading dot.
const simple = ['zip', 'rar', '7z', 'gz', 'archive', 'A##'];
const extended = [...simple, 'tar.bz2'];
const names = [
  ['MyData.a##', simple],
  ['MyData.tar.Gz', simple],
  ['MyData.gzip', simple],
  ['MyData.7z.backup', simple],
  ['MyData...', simple],
  ['MyData', simple],
  ['MyData_v1.0.tar.bz2', extended],
  ['MyData_v1.0.bz2', extended],
  ['MyData_v1.0.tar.bz2', simple],
  ['archive.tar.gz', ['tar.gz']],
  ['archive.gz', ['tar.gz']],
  ['archive.tar.gz', ['gz']],
  ['xtar.bz2', extended],
  ['a.tar.bz2.sig', extended],
  ['a.7Z.Gz.ZiP', ['7z.gz.zip']],
  ['a.7zXgz.zip', ['7z.gz.zip']],
  ['a.雪.β', ['雪.β']],
  ['.ZIP', simple],
  ['xzip', simple],
  ['雪.TAR.bZ2', extended],
  ['file', []],
  ['a.X+Y', ['x+y']],
  ['zip', simple],
];
const extension = withText({
  pageid: 10271,
  revision: 417306,
  name: 'extension',
  textLists: true,
  predicates: true,
  inputs: names,
  expected: names.map(([file, exts]) =>
    Number(
      exts.some((ext) => file.toLowerCase().endsWith(`.${ext.toLowerCase()}`))
    )
  ),
  javascript: `// Dotted extensions are supported. Fold ASCII letters only and compare other scalars literally.
function extension(file, exts) {
  const lower = "abcdefghijklmnopqrstuvwxyz";
  const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const n = ut_scalar_length(file);
  for (let i = 0; i < exts.length; i++) {
    const m = ut_scalar_length(exts[i]);
    if (m < n && ut_scalar_at(file, n - m - 1) === ".") {
      let j = 0;
      while (j < m) {
        let a = ut_scalar_at(file, n - m + j);
        let b = ut_scalar_at(exts[i], j);
        for (let k = 0; k < 26; k++) {
          const capital = ut_scalar_at(upper, k);
          if (a === capital) {
            a = ut_scalar_at(lower, k);
          }
          if (b === capital) {
            b = ut_scalar_at(lower, k);
          }
        }
        if (a !== b) {
          j = m;
        }
        j++;
      }
      if (j === m) {
        return true;
      }
    }
  }
  return false;
}`,
  python: `# Dotted extensions are supported. Fold ASCII letters only and compare other scalars literally.
def extension(file, exts):
    upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    lower = "abcdefghijklmnopqrstuvwxyz"
    n = ut_scalar_length(file)
    for i in range(len(exts)):
        width = ut_scalar_length(exts[i])
        start = n - width
        if start > 0 and ut_scalar_at(file, start - 1) == ".":
            matched = 0
            for j in range(width):
                a = ut_scalar_at(file, start + j)
                b = ut_scalar_at(exts[i], j)
                if a != b:
                    for k in range(26):
                        if a == ut_scalar_at(lower, k):
                            a = ut_scalar_at(upper, k)
                        if b == ut_scalar_at(lower, k):
                            b = ut_scalar_at(upper, k)
                if a == b:
                    matched += 1
            if matched == width:
                return True
    return False`,
  go: `// Dotted extensions are supported. Fold ASCII letters only and compare other scalars literally.
func extension(file string, exts []string) bool {
    alphabet := "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
    n := ut_scalar_length(file)
    for i := 0; i < len(exts); i++ {
        m := ut_scalar_length(exts[i])
        if m < n && ut_scalar_at(file, n - m - 1) == "." {
            errors := 0
            for j := 1; j <= m; j++ {
                a := ut_scalar_at(file, n - j)
                b := ut_scalar_at(exts[i], m - j)
                for k := 0; k < 26; k++ {
                    if a == ut_scalar_at(alphabet, k) {
                        a = ut_scalar_at(alphabet, k + 26)
                    }
                    if b == ut_scalar_at(alphabet, k) {
                        b = ut_scalar_at(alphabet, k + 26)
                    }
                }
                if a != b {
                    errors++
                }
            }
            if errors == 0 {
                return true
            }
        }
    }
    return false
}`,
  rust: `// Dotted extensions are supported. Fold ASCII letters only and compare other scalars literally.
fn extension(file: &str, exts: Vec<String>) -> bool {
    let lower = "abcdefghijklmnopqrstuvwxyz";
    let upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let n = ut_scalar_length(file);
    let count = exts.len() as i64;
    for i in 0..count {
        let size = ut_scalar_length(&exts[i as usize]);
        let start = n - size;
        if start > 0 && ut_scalar_at(file, start - 1) == "." {
            let mut good = 0;
            for j in 0..size {
                let mut a = ut_scalar_at(file, start + j);
                let mut b = ut_scalar_at(&exts[i as usize], j);
                for k in 0..26 {
                    let capital = ut_scalar_at(upper, k);
                    if a == capital {
                        a = ut_scalar_at(lower, k);
                    }
                    if b == capital {
                        b = ut_scalar_at(lower, k);
                    }
                }
                if a == b {
                    good += 1;
                }
            }
            if good == size {
                return true;
            }
        }
    }
    return false;
}`,
});
export const characterOrder = [identifiers, shuffle, extension];
