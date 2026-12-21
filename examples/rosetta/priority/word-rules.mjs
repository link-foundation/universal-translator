import { withText } from './strings.mjs';

const settings = [
  [20, [3, 5, 7], ['Fizz', 'Buzz', 'Baxx']],
  [105, [7, 3, 5], ['Baxx', 'Fizz', 'Buzz']],
  [12, [6, 2, 4, 3], ['Six', 'Two', 'Four', 'Three']],
  [4, [], []],
  [0, [2], ['Test']],
];
const fizz = {
  pageid: 10551,
  revision: 416129,
  name: 'fizzbuzz',
  textLists: [2],
  inputs: settings,
  expected: settings.map(([limit, divisors, words]) => {
    const sorted = divisors
      .map((d, i) => [d, words[i]])
      .sort(([a], [b]) => a - b);
    return Array.from(
      { length: limit },
      (_, i) =>
        sorted
          .filter(([d]) => (i + 1) % d === 0)
          .map(([, s]) => s)
          .join('') || i + 1
    ).join('\n');
  }),
  javascript: `function fizzbuzz(limit, factors, words) {
  const size = factors.length;
  const order = new Array(size).fill(0);
  for (let i = 0; i < size; i++) {
    let pos = i;
    while (pos > 0 && factors[order[pos - 1]] > factors[i]) {
      order[pos] = order[pos - 1];
      pos--;
    }
    order[pos] = i;
  }
  let out = "";
  for (let n = 1; n <= limit; n++) {
    if (n > 1) {
      out += "\\n";
    }
    let found = false;
    for (let j = 0; j < size; j++) {
      const k = order[j];
      if (n % factors[k] === 0) {
        out += words[k];
        found = true;
      }
    }
    if (!found) {
      out = \`\${out}\${n}\`;
    }
  }
  return out;
}`,
  python: `def fizzbuzz(limit, factors, words):
    size = len(factors)
    order = [0] * size
    for i in range(size):
        rank = 0
        for j in range(size):
            if factors[j] < factors[i] or (factors[j] == factors[i] and j < i):
                rank += 1
        order[rank] = i
    result = ""
    for n in range(1, limit + 1):
        if n > 1:
            result += "\\n"
        row = ""
        for p in range(size):
            k = order[p]
            if n % factors[k] == 0:
                row += words[k]
        if row == "":
            result = f"{result}{n}"
        else:
            result += row
    return result`,
  go: `func fizzbuzz(limit int, factors []int, words []string) string {
    rows := make([]string, limit)
    used := make([]int, len(factors))
    for k := 0; k < len(factors); k++ {
        best := -1
        for j := 0; j < len(factors); j++ {
            if used[j] == 0 && (best < 0 || factors[j] < factors[best]) {
                best = j
            }
        }
        used[best] = 1
        v := factors[best]
        for v <= limit {
            rows[v - 1] += words[best]
            v += factors[best]
        }
    }
    result := ""
    for i := 0; i < limit; i++ {
        if i > 0 {
            result += "\\n"
        }
        if rows[i] == "" {
            number := i + 1
            result = fmt.Sprintf("%v%v", result, number)
        } else {
            result += rows[i]
        }
    }
    return result
}`,
  rust: `fn fizzbuzz(limit: i64, factors: Vec<i64>, words: Vec<String>) -> String {
    let size = factors.len() as i64;
    let mut order = vec![0; size as usize];
    for i in 0..size {
        order[i as usize] = i;
    }
    for p in 0..size {
        for j in 1..size - p {
            let a = order[(j - 1) as usize];
            let b = order[j as usize];
            if factors[a as usize] > factors[b as usize] {
                order[(j - 1) as usize] = b;
                order[j as usize] = a;
            }
        }
    }
    let mut out = String::new();
    for n in 1..limit + 1 {
        if n > 1 {
            out.push_str("\\n");
        }
        let mut hit = false;
        for t in 0..size {
            let k = order[t as usize];
            if n % factors[k as usize] == 0 {
                out.push_str(&words[k as usize]);
                hit = true;
            }
        }
        if !hit {
            out = format!("{}{}", out, n);
        }
    }
    return out;
}`,
};

// Regular present active indicative. A class argument disambiguates unmarked -ere.
const latin = withText({
  pageid: 13886,
  revision: 415722,
  name: 'conjugate',
  inputs: [
    ['amare', 1],
    ['monere', 2],
    ['regere', 3],
    ['audire', 4],
    ['laudare', 1],
    ['videre', 2],
    ['ducere', 3],
    ['venire', 4],
  ],
  expected: [
    'amo amas amat amamus amatis amant',
    'moneo mones monet monemus monetis monent',
    'rego regis regit regimus regitis regunt',
    'audio audis audit audimus auditis audiunt',
    'laudo laudas laudat laudamus laudatis laudant',
    'video vides videt videmus videtis vident',
    'duco ducis ducit ducimus ducitis ducunt',
    'venio venis venit venimus venitis veniunt',
  ].map((row) => row.replaceAll(' ', '\n')),
  javascript: `function conjugate(verb, kind) {
  const stem = ut_scalar_slice(verb, 0, ut_scalar_length(verb) - 3);
  const base = stem + ut_scalar_at("aeii", kind - 1);
  let first = stem;
  if (kind === 2 || kind === 4) {
    first = base;
  }
  let last = base;
  if (kind === 3) {
    last = stem;
  }
  if (kind >= 3) {
    last += "u";
  }
  return first + "o\\n" + base + "s\\n" + base + "t\\n" + base + "mus\\n" + base + "tis\\n" + last + "nt";
}`,
  python: `def conjugate(verb, kind):
    stem = ut_scalar_slice(verb, 0, ut_scalar_length(verb) - 3)
    base = stem + ut_scalar_at("aeii", kind - 1)
    first = stem
    if kind == 2 or kind == 4:
        first = base
    last = base
    if kind == 3:
        last = stem
    if kind >= 3:
        last += "u"
    return first + "o\\n" + base + "s\\n" + base + "t\\n" + base + "mus\\n" + base + "tis\\n" + last + "nt"`,
  go: `func conjugate(verb string, kind int) string {
  stem := ut_scalar_slice(verb, 0, ut_scalar_length(verb) - 3)
  base := stem + ut_scalar_at("aeii", kind - 1)
  first := stem
  if kind == 2 || kind == 4 {
    first = base
  }
  last := base
  if kind == 3 {
    last = stem
  }
  if kind >= 3 {
    last += "u"
  }
  return first + "o\\n" + base + "s\\n" + base + "t\\n" + base + "mus\\n" + base + "tis\\n" + last + "nt"
}`,
  rust: `fn conjugate(verb: &str, kind: i64) -> String {
  let stem = ut_scalar_slice(verb, 0, ut_scalar_length(verb) - 3);
  let base = format!("{}{}", stem, ut_scalar_at("aeii", kind - 1));
  let mut first = stem.clone();
  if kind == 2 || kind == 4 {
    first = base.clone();
  }
  let mut last = base.clone();
  if kind == 3 {
    last = stem.clone();
  }
  if kind >= 3 {
    last.push_str("u");
  }
  return format!("{}o\\n{}s\\n{}t\\n{}mus\\n{}tis\\n{}nt", first, base, base, base, base, last);
}`,
});

// Every letter in this set appears with only one possible partner. Blocks
// offering the same letter are interchangeable, even with faces reversed.
const faces =
  'BO XK DQ CP NA GT RE TG QD FS JW HU VI AN OB ER FS LY PC ZM'.split(' ');
const words = [
  'A',
  'BARK',
  'BOOK',
  'TREAT',
  'COMMON',
  'SQUAD',
  'CONFUSE',
  'bArK',
  'oB',
  'obb',
  'xk',
  'fs',
  'Aa',
  'aaa',
  '',
  '!',
];
function spell(word, available) {
  if (!word) {
    return true;
  }
  return available.some(
    (pair, i) =>
      pair.includes(word[0]) &&
      spell(
        word.slice(1),
        available.filter((_, j) => i !== j)
      )
  );
}
const blocks = withText({
  pageid: 9861,
  revision: 420239,
  name: 'can_spell',
  predicates: true,
  inputs: words.map((word) => [word]),
  expected: words.map((word) => Number(spell(word.toUpperCase(), faces))),
  javascript: `function can_spell(word) {
  const upper = "${faces.join('')}";
  const lower = "${faces.join('').toLowerCase()}";
  const used = new Array(20).fill(0);
  for (let i = 0; i < ut_scalar_length(word); i++) {
    const letter = ut_scalar_at(word, i);
    let pos = 0;
    while (pos < 40 && (used[Math.floor(pos / 2)] === 1 || (ut_scalar_at(upper, pos) !== letter && ut_scalar_at(lower, pos) !== letter))) {
      pos++;
    }
    if (pos === 40) {
      return false;
    }
    used[Math.floor(pos / 2)] = 1;
  }
  return true;
}`,
  python: `def can_spell(word):
    upper = "${faces.join('')}"
    lower = "${faces.join('').toLowerCase()}"
    used = [0] * 20
    for i in range(ut_scalar_length(word)):
        letter = ut_scalar_at(word, i)
        pos = 0
        while pos < 40 and (used[pos // 2] == 1 or (ut_scalar_at(upper, pos) != letter and ut_scalar_at(lower, pos) != letter)):
            pos += 1
        if pos == 40:
            return False
        used[pos // 2] = 1
    return True`,
  go: `func can_spell(word string) bool {
  upper := "${faces.join('')}"
  lower := "${faces.join('').toLowerCase()}"
  used := make([]int, 20)
  for i := 0; i < ut_scalar_length(word); i++ {
    letter := ut_scalar_at(word, i)
    pos := 0
    for pos < 40 && (used[pos / 2] == 1 || (ut_scalar_at(upper, pos) != letter && ut_scalar_at(lower, pos) != letter)) {
      pos++
    }
    if pos == 40 {
      return false
    }
    used[pos / 2] = 1
  }
  return true
}`,
  rust: `fn can_spell(word: &str) -> bool {
  let upper = "${faces.join('')}";
  let lower = "${faces.join('').toLowerCase()}";
  let mut used = vec![0; 20];
  for i in 0..ut_scalar_length(word) {
    let letter = ut_scalar_at(word, i);
    let mut pos = 0;
    while pos < 40 && (used[(pos / 2) as usize] == 1 || (ut_scalar_at(upper, pos) != letter && ut_scalar_at(lower, pos) != letter)) {
      pos += 1;
    }
    if pos == 40 {
      return false;
    }
    used[(pos / 2) as usize] = 1;
  }
  return true;
}`,
});
export const wordRules = [fizz, latin, blocks];
