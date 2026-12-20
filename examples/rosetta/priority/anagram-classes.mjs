import { withText } from './strings.mjs';

import { spelling, nameOf } from './english-scales.mjs';
function letters(s) {
  const counts = Array(26).fill(0);
  for (const c of s.toLowerCase().replace(/[^a-z]/g, '')) {
    counts[c.charCodeAt(0) - 97]++;
  }
  return counts.join(',');
}
function clusters(limit) {
  const values = Array.from({ length: limit + 1 }, (_, i) => i);
  const groups = Object.values(
    Object.groupBy(values, (i) => letters(nameOf(i)))
  ).filter((group) => group.length > 1);
  const hits = groups.flat().sort((a, b) => a - b);
  const size = Math.max(...groups.map((g) => g.length));
  return [
    hits.slice(0, 30).join(' '),
    `count ${hits.length}`,
    ...groups.filter((g) => g.length === size).map((g) => g.join(' ')),
  ].join('\n');
}
// Group exact sorted letters. Each number stores the first member of its
// class, letting us print qualifying numbers in numerical order.
const anagrams = withText({
  pageid: 18606,
  revision: 420821,
  name: 'anagrams',
  inputs: [[1000]],
  expected: [clusters(1000)],
  javascript: `${spelling.javascript}\n\nfunction anagrams(limit) {
  const size = limit + 1;
  const keys = new Array(size).fill("");
  const first = new Array(size).fill(0);
  const counts = new Array(size).fill(0);
  const heads = new Array(64).fill(0);
  const next = new Array(size).fill(0);
  let largest = 0;
  for (let i = 0; i < size; i++) {
    const word = spell(i, 0);
    let key = "";
    for (let j = 0; j < ut_scalar_length(word); j++) {
      const c = ut_scalar_at(word, j);
      if (c !== " " && c !== "-") {
        let p = ut_scalar_length(key);
        while (p > 0 && ut_scalar_compare(ut_scalar_at(key, p - 1), c) > 0) {
          p--;
        }
        key = ut_scalar_slice(key, 0, p) + c + ut_scalar_slice(key, p, ut_scalar_length(key));
      }
    }
    const length = ut_scalar_length(key);
    let link = heads[length];
    while (link > 0 && keys[link - 1] !== key) {
      link = next[link - 1];
    }
    if (link === 0) {
      keys[i] = key;
      next[i] = heads[length];
      link = i + 1;
      heads[length] = link;
    }
    first[i] = link - 1;
    counts[link - 1]++;
    if (counts[link - 1] > largest) {
      largest = counts[link - 1];
    }
  }
  let total = 0;
  let out = "";
  for (let a = 0; a < size; a++) {
    if (counts[first[a]] > 1) {
      if (total < 30) {
        if (total > 0) {
          out += " ";
        }
        out = \`\${out}\${a}\`;
      }
      total++;
    }
  }
  out = \`\${out}\\ncount \${total}\`;
  for (let b = 0; b < size; b++) {
    if (counts[b] === largest && largest > 1) {
      out = \`\${out}\\n\${b}\`;
      for (let k = b + 1; k < size; k++) {
        if (first[k] === b) {
          out = \`\${out} \${k}\`;
        }
      }
    }
  }
  return out;
}`,
  python: `${spelling.python}\n\ndef anagrams(limit):
    size = limit + 1
    keys = [""] * size
    first = [0] * size
    counts = [0] * size
    heads = [0] * 64
    links = [0] * size
    largest = 0
    for i in range(size):
        word = spell(i, 0)
        key = ""
        for j in range(ut_scalar_length(word)):
            c = ut_scalar_at(word, j)
            if c != " " and c != "-":
                p = ut_scalar_length(key)
                while p > 0 and ut_scalar_compare(ut_scalar_at(key, p - 1), c) > 0:
                    p -= 1
                key = ut_scalar_slice(key, 0, p) + c + ut_scalar_slice(key, p, ut_scalar_length(key))
        length = ut_scalar_length(key)
        link = heads[length]
        while link > 0 and keys[link - 1] != key:
            link = links[link - 1]
        if link == 0:
            keys[i] = key
            links[i] = heads[length]
            link = i + 1
            heads[length] = link
        first[i] = link - 1
        counts[link - 1] += 1
        if counts[link - 1] > largest:
            largest = counts[link - 1]
    total = 0
    out = ""
    for a in range(size):
        if counts[first[a]] > 1:
            if total < 30:
                if total > 0:
                    out += " "
                out = f"{out}{a}"
            total += 1
    out = f"{out}\\ncount {total}"
    for b in range(size):
        if counts[b] == largest and largest > 1:
            out = f"{out}\\n{b}"
            for k in range(b + 1, size):
                if first[k] == b:
                    out = f"{out} {k}"
    return out`,
  go: `${spelling.go}\n\nfunc anagrams(limit int) string {
  size := limit + 1
  keys := make([]string, size)
  first := make([]int, size)
  counts := make([]int, size)
  heads := make([]int, 64)
  next := make([]int, size)
  largest := 0
  for i := 0; i < size; i++ {
    word := spell(i, 0)
    key := ""
    for j := 0; j < ut_scalar_length(word); j++ {
      c := ut_scalar_at(word, j)
      if c != " " && c != "-" {
        p := ut_scalar_length(key)
        for p > 0 && ut_scalar_compare(ut_scalar_at(key, p - 1), c) > 0 {
          p--
        }
        key = ut_scalar_slice(key, 0, p) + c + ut_scalar_slice(key, p, ut_scalar_length(key))
      }
    }
    length := ut_scalar_length(key)
    link := heads[length]
    for link > 0 && keys[link - 1] != key {
      link = next[link - 1]
    }
    if link == 0 {
      keys[i] = key
      next[i] = heads[length]
      link = i + 1
      heads[length] = link
    }
    first[i] = link - 1
    counts[link - 1]++
    if counts[link - 1] > largest {
      largest = counts[link - 1]
    }
  }
  total := 0
  out := ""
  for a := 0; a < size; a++ {
    if counts[first[a]] > 1 {
      if total < 30 {
        if total > 0 {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, a)
      }
      total++
    }
  }
  out = fmt.Sprintf("%v\\ncount %v", out, total)
  for b := 0; b < size; b++ {
    if counts[b] == largest && largest > 1 {
      out = fmt.Sprintf("%v\\n%v", out, b)
      for k := b + 1; k < size; k++ {
        if first[k] == b {
          out = fmt.Sprintf("%v %v", out, k)
        }
      }
    }
  }
  return out
}`,
  rust: `${spelling.rust}\n\nfn anagrams(limit: i64) -> String {
  let size = limit + 1;
  let mut keys = vec![String::new(); size as usize];
  let mut first = vec![0; size as usize];
  let mut counts = vec![0; size as usize];
  let mut heads = vec![0; 64];
  let mut next = vec![0; size as usize];
  let mut largest = 0;
  for i in 0..size {
    let word = spell(i, 0);
    let mut key = String::new();
    for j in 0..ut_scalar_length(&word) {
      let c = ut_scalar_at(&word, j);
      if c != " " && c != "-" {
        let mut p = ut_scalar_length(&key);
        while p > 0 && ut_scalar_compare(&ut_scalar_at(&key, p - 1), &c) > 0 {
          p -= 1;
        }
        key = format!("{}{}{}", ut_scalar_slice(&key, 0, p), c, ut_scalar_slice(&key, p, ut_scalar_length(&key)));
      }
    }
    let length = ut_scalar_length(&key);
    let mut link = heads[length as usize];
    while link > 0 && keys[(link - 1) as usize] != key {
      link = next[(link - 1) as usize];
    }
    if link == 0 {
      keys[i as usize] = key;
      next[i as usize] = heads[length as usize];
      link = i + 1;
      heads[length as usize] = link;
    }
    first[i as usize] = link - 1;
    counts[(link - 1) as usize] += 1;
    if counts[(link - 1) as usize] > largest {
      largest = counts[(link - 1) as usize];
    }
  }
  let mut total = 0;
  let mut out = String::new();
  for a in 0..size {
    if counts[first[a as usize] as usize] > 1 {
      if total < 30 {
        if total > 0 {
          out.push_str(" ");
        }
        out = format!("{}{}", out, a);
      }
      total += 1;
    }
  }
  out = format!("{}\\ncount {}", out, total);
  for b in 0..size {
    if counts[b as usize] == largest && largest > 1 {
      out = format!("{}\\n{}", out, b);
      for k in b + 1..size {
        if first[k as usize] == b {
          out = format!("{} {}", out, k);
        }
      }
    }
  }
  return out;
}`,
});

// Test both pinned label sets and a duplicate control. Normalize case and spaces for
// duplicate checks, then sort letters separately within each pair. A chain
// by length retains every previous pair for each possible rearrangement.
const base = [
  'Alabama',
  'Alaska',
  'Arizona',
  'Arkansas',
  'California',
  'Colorado',
  'Connecticut',
  'Delaware',
  'Florida',
  'Georgia',
  'Hawaii',
  'Idaho',
  'Illinois',
  'Indiana',
  'Iowa',
  'Kansas',
  'Kentucky',
  'Louisiana',
  'Maine',
  'Maryland',
  'Massachusetts',
  'Michigan',
  'Minnesota',
  'Mississippi',
  'Missouri',
  'Montana',
  'Nebraska',
  'Nevada',
  'New Hampshire',
  'New Jersey',
  'New Mexico',
  'New York',
  'North Carolina',
  'North Dakota',
  'Ohio',
  'Oklahoma',
  'Oregon',
  'Pennsylvania',
  'Rhode Island',
  'South Carolina',
  'South Dakota',
  'Tennessee',
  'Texas',
  'Utah',
  'Vermont',
  'Virginia',
  'Washington',
  'West Virginia',
  'Wisconsin',
  'Wyoming',
];
const extra = ['New Kory', 'Wen Kory', 'York New', 'Kory New', 'New Kory'];
const lists = [
  base,
  base.concat(extra),
  ['A B', 'ab', 'ba', 'c', 'ac', 'b', 'AC', 'B'],
];
function pairs(names) {
  const normalized = names.map((name) =>
    name.toLowerCase().replaceAll(' ', '')
  );
  const unique = names.filter(
    (_, i) => normalized.indexOf(normalized[i]) === i
  );
  const classes = new Map();
  const rows = [];
  for (const [i, left] of unique.entries()) {
    for (const right of unique.slice(i + 1)) {
      const key = letters(left + right);
      const matches = classes.get(key) ?? [];
      for (const [a, b] of matches) {
        if (new Set([left, right, a, b]).size === 4) {
          rows.push(`${a} + ${b} = ${left} + ${right}`);
        }
      }
      matches.unshift([left, right]);
      classes.set(key, matches);
    }
  }
  return rows.join('\n');
}
const puzzle = withText({
  pageid: 7713,
  revision: 418210,
  name: 'pair_names',
  textLists: true,
  inputs: lists.map((list) => [list]),
  expected: lists.map(pairs),
  javascript: `function pair_names(names) {
  const size = names.length;
  const words = new Array(size).fill("");
  let longest = 0;
  for (let i = 0; i < size; i++) {
    let name = "";
    for (let j = 0; j < ut_scalar_length(names[i]); j++) {
      const c = ut_scalar_at(names[i], j);
      if (c !== " ") {
        let p = 0;
        while (ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", p) !== c && ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p) !== c) {
          p++;
        }
        name += ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p);
      }
    }
    if (ut_scalar_length(name) > longest) {
      longest = ut_scalar_length(name);
    }
    words[i] = name;
    for (let k = 0; k < i; k++) {
      if (words[k] === name) {
        words[i] = "";
      }
    }
  }
  const cap = size * size + 1;
  const keys = new Array(cap).fill("");
  const first = new Array(cap).fill(0);
  const second = new Array(cap).fill(0);
  const links = new Array(cap).fill(0);
  const heads = new Array(2 * longest + 1).fill(0);
  let count = 0;
  let out = "";
  for (let a = 0; a < size; a++) {
    for (let b = a + 1; b < size; b++) {
      if (words[a] !== "" && words[b] !== "") {
        const joined = words[a] + words[b];
        const n = ut_scalar_length(joined);
        let key = "";
        for (let t = 0; t < n; t++) {
          const letter = ut_scalar_at(joined, t);
          let pos = t;
          while (pos > 0 && ut_scalar_compare(ut_scalar_at(key, pos - 1), letter) > 0) {
            pos--;
          }
          key = ut_scalar_slice(key, 0, pos) + letter + ut_scalar_slice(key, pos, t);
        }
        let link = heads[n];
        while (link > 0) {
          if (keys[link] === key && first[link] !== a && second[link] !== a && second[link] !== b) {
            if (out !== "") {
              out += "\\n";
            }
            out += names[first[link]] + " + " + names[second[link]] + " = " + names[a] + " + " + names[b];
          }
          link = links[link];
        }
        count++;
        keys[count] = key;
        first[count] = a;
        second[count] = b;
        links[count] = heads[n];
        heads[n] = count;
      }
    }
  }
  return out;
}`,
  python: `def pair_names(names):
    size = len(names)
    words = [""] * size
    longest = 0
    for i in range(size):
        name = ""
        for j in range(ut_scalar_length(names[i])):
            c = ut_scalar_at(names[i], j)
            if c != " ":
                p = 0
                while ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", p) != c and ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p) != c:
                    p += 1
                name += ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p)
        if ut_scalar_length(name) > longest:
            longest = ut_scalar_length(name)
        words[i] = name
        for k in range(i):
            if words[k] == name:
                words[i] = ""
    cap = size * size + 1
    keys = [""] * cap
    first = [0] * cap
    second = [0] * cap
    links = [0] * cap
    heads = [0] * (2 * longest + 1)
    count = 0
    out = ""
    for a in range(size):
        for b in range(a + 1, size):
            if words[a] != "" and words[b] != "":
                joined = words[a] + words[b]
                n = ut_scalar_length(joined)
                key = ""
                for t in range(n):
                    letter = ut_scalar_at(joined, t)
                    pos = t
                    while pos > 0 and ut_scalar_compare(ut_scalar_at(key, pos - 1), letter) > 0:
                        pos -= 1
                    key = ut_scalar_slice(key, 0, pos) + letter + ut_scalar_slice(key, pos, t)
                link = heads[n]
                while link > 0:
                    if keys[link] == key and first[link] != a and second[link] != a and second[link] != b:
                        if out != "":
                            out += "\\n"
                        out += names[first[link]] + " + " + names[second[link]] + " = " + names[a] + " + " + names[b]
                    link = links[link]
                count += 1
                keys[count] = key
                first[count] = a
                second[count] = b
                links[count] = heads[n]
                heads[n] = count
    return out`,
  go: `func pair_names(names []string) string {
  size := len(names)
  words := make([]string, size)
  longest := 0
  for i := 0; i < size; i++ {
    name := ""
    for j := 0; j < ut_scalar_length(names[i]); j++ {
      c := ut_scalar_at(names[i], j)
      if c != " " {
        p := 0
        for ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", p) != c && ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p) != c {
          p++
        }
        name += ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p)
      }
    }
    if ut_scalar_length(name) > longest {
      longest = ut_scalar_length(name)
    }
    words[i] = name
    for k := 0; k < i; k++ {
      if words[k] == name {
        words[i] = ""
      }
    }
  }
  cap := size * size + 1
  keys := make([]string, cap)
  first := make([]int, cap)
  second := make([]int, cap)
  links := make([]int, cap)
  heads := make([]int, 2 * longest + 1)
  count := 0
  out := ""
  for a := 0; a < size; a++ {
    for b := a + 1; b < size; b++ {
      if words[a] != "" && words[b] != "" {
        joined := words[a] + words[b]
        n := ut_scalar_length(joined)
        key := ""
        for t := 0; t < n; t++ {
          letter := ut_scalar_at(joined, t)
          pos := t
          for pos > 0 && ut_scalar_compare(ut_scalar_at(key, pos - 1), letter) > 0 {
            pos--
          }
          key = ut_scalar_slice(key, 0, pos) + letter + ut_scalar_slice(key, pos, t)
        }
        link := heads[n]
        for link > 0 {
          if keys[link] == key && first[link] != a && second[link] != a && second[link] != b {
            if out != "" {
              out += "\\n"
            }
            out += names[first[link]] + " + " + names[second[link]] + " = " + names[a] + " + " + names[b]
          }
          link = links[link]
        }
        count++
        keys[count] = key
        first[count] = a
        second[count] = b
        links[count] = heads[n]
        heads[n] = count
      }
    }
  }
  return out
}`,
  rust: `fn pair_names(names: Vec<String>) -> String {
  let size = names.len() as i64;
  let mut words = vec![String::new(); size as usize];
  let mut longest = 0;
  for i in 0..size {
    let mut name = String::new();
    for j in 0..ut_scalar_length(&names[i as usize]) {
      let c = ut_scalar_at(&names[i as usize], j);
      if c != " " {
        let mut p = 0;
        while ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", p) != c && ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p) != c {
          p += 1;
        }
        name.push_str(&ut_scalar_at("abcdefghijklmnopqrstuvwxyz", p));
      }
    }
    if ut_scalar_length(&name) > longest {
      longest = ut_scalar_length(&name);
    }
    words[i as usize] = name.clone();
    for k in 0..i {
      if words[k as usize] == name {
        words[i as usize] = String::new();
      }
    }
  }
  let cap = size * size + 1;
  let mut keys = vec![String::new(); cap as usize];
  let mut first = vec![0; cap as usize];
  let mut second = vec![0; cap as usize];
  let mut links = vec![0; cap as usize];
  let mut heads = vec![0; (2 * longest + 1) as usize];
  let mut count = 0;
  let mut out = String::new();
  for a in 0..size {
    for b in a + 1..size {
      if words[a as usize] != "" && words[b as usize] != "" {
        let joined = format!("{}{}", words[a as usize], words[b as usize]);
        let n = ut_scalar_length(&joined);
        let mut key = String::new();
        for t in 0..n {
          let letter = ut_scalar_at(&joined, t);
          let mut pos = t;
          while pos > 0 && ut_scalar_compare(&ut_scalar_at(&key, pos - 1), &letter) > 0 {
            pos -= 1;
          }
          key = format!("{}{}{}", ut_scalar_slice(&key, 0, pos), letter, ut_scalar_slice(&key, pos, t));
        }
        let mut link = heads[n as usize];
        while link > 0 {
          if keys[link as usize] == key && first[link as usize] != a && second[link as usize] != a && second[link as usize] != b {
            if out != "" {
              out.push_str("\\n");
            }
            out = format!("{}{} + {} = {} + {}", out, names[first[link as usize] as usize], names[second[link as usize] as usize], names[a as usize], names[b as usize]);
          }
          link = links[link as usize];
        }
        count += 1;
        keys[count as usize] = key;
        first[count as usize] = a;
        second[count as usize] = b;
        links[count as usize] = heads[n as usize];
        heads[n as usize] = count;
      }
    }
  }
  return out;
}`,
});
export const anagramClasses = [anagrams, puzzle];
