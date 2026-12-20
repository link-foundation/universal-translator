// The programs index sorted scalar sequences. The reference groups words
// directly, preserving the order of the first word for each output row.
function signature(word) {
  return [...word].sort().join('');
}

function classes(entries) {
  return Map.groupBy(entries, signature);
}

// Keep the bucket function separate from equality. All characters outside
// a-z can share buckets without changing any match.
export const buckets = {
  javascript: `function bucket(key, capacity) {
  let code = 0;
  for (let i = 0; i < ut_scalar_length(key); i++) {
    const letter = ut_scalar_at(key, i);
    let lo = 0;
    let hi = 26;
    while (lo < hi) {
      const mid = Math.trunc((lo + hi) / 2);
      if (ut_scalar_compare(letter, ut_scalar_at("abcdefghijklmnopqrstuvwxyz", mid)) > 0) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    code = (code * 31 + lo + 1) % capacity;
  }
  return code;
}`,
  python: `def bucket(key, capacity):
    value = 0
    letters = "abcdefghijklmnopqrstuvwxyz"
    for j in range(ut_scalar_length(key)):
        symbol = ut_scalar_at(key, j)
        first = 0
        last = 25
        while first <= last:
            center = (first + last) // 2
            if ut_scalar_compare(ut_scalar_at(letters, center), symbol) < 0:
                first = center + 1
            else:
                last = center - 1
        value = (31 * value + first + 1) % capacity
    return value`,
  go: `func bucket(key string, capacity int) int {
    total := 0
    for i := ut_scalar_length(key) - 1; i >= 0; i-- {
        c := ut_scalar_at(key, i)
        start := 0
        end := 26
        for start < end {
            mid := start + (end - start) / 2
            if ut_scalar_compare(ut_scalar_at("abcdefghijklmnopqrstuvwxyz", mid), c) < 0 {
                start = mid + 1
            } else {
                end = mid
            }
        }
        total = (total * 29 + start + 1) % capacity
    }
    return total
}`,
  rust: `fn bucket(key: &str, capacity: i64) -> i64 {
    let mut result = 0;
    for pos in 0..ut_scalar_length(key) {
        let c = ut_scalar_at(key, pos);
        let mut lo = 0;
        let mut hi = 26;
        while lo < hi {
            let i = (hi + lo) / 2;
            if ut_scalar_compare(&c, &ut_scalar_at("abcdefghijklmnopqrstuvwxyz", i)) > 0 {
                lo = i + 1;
            } else {
                hi = i;
            }
        }
        result = (result * 37 + lo + 1) % capacity;
    }
    result
}`,
};

const helpers = {
  javascript: `function ordered(word) {
  let key = "";
  for (let i = 0; i < ut_scalar_length(word); i++) {
    const letter = ut_scalar_at(word, i);
    let at = i;
    while (at > 0 && ut_scalar_compare(ut_scalar_at(key, at - 1), letter) > 0) {
      at--;
    }
    key = ut_scalar_slice(key, 0, at) + letter + ut_scalar_slice(key, at, i);
  }
  return key;
}

${buckets.javascript}`,
  python: `def ordered(word):
    result = ""
    length = ut_scalar_length(word)
    for i in range(length - 1, -1, -1):
        char = ut_scalar_at(word, i)
        p = 0
        n = ut_scalar_length(result)
        while p < n and ut_scalar_compare(char, ut_scalar_at(result, p)) > 0:
            p += 1
        result = ut_scalar_slice(result, 0, p) + char + ut_scalar_slice(result, p, n)
    return result

${buckets.python}`,
  go: `func ordered(word string) string {
    key := ""
    n := ut_scalar_length(word)
    for i := 0; i < n; i++ {
        c := ut_scalar_at(word, i)
        p := 0
        for p < i && ut_scalar_compare(ut_scalar_at(key, p), c) < 0 {
            p++
        }
        key = ut_scalar_slice(key, 0, p) + c + ut_scalar_slice(key, p, i)
    }
    return key
}

${buckets.go}`,
  rust: `fn ordered(word: &str) -> String {
    let mut sorted = String::new();
    let mut length = 0;
    while length < ut_scalar_length(word) {
        let c = ut_scalar_at(word, length);
        let mut start = 0;
        let mut end = length;
        while start < end {
            let at = (start + end) / 2;
            if ut_scalar_compare(&c, &ut_scalar_at(&sorted, at)) < 0 {
                end = at;
            } else {
                start = at + 1;
            }
        }
        sorted = format!("{}{}{}", ut_scalar_slice(&sorted, 0, start), c, ut_scalar_slice(&sorted, start, length));
        length += 1;
    }
    sorted
}

${buckets.rust}`,
};

// One-based links reserve zero for the end of a chain, even for an empty
// dictionary. Traversal visits candidate words in input order.
export function indexed(body) {
  return {
    helpers,
    javascript: `const capacity = 2 * size + 1;
const keys = new Array(size).fill("");
const heads = new Array(capacity).fill(0);
const links = new Array(size).fill(0);
for (let row = size - 1; row >= 0; row--) {
  const key = ordered(words[row]);
  keys[row] = key;
  const slot = bucket(key, capacity);
  links[row] = heads[slot];
  heads[slot] = row + 1;
}
${body.javascript}`,
    python: `capacity = size * 2 + 1
keys = [""] * size
heads = [0] * capacity
links = [0] * size
for row in range(size - 1, -1, -1):
    keys[row] = ordered(words[row])
    slot = bucket(keys[row], capacity)
    links[row] = heads[slot]
    heads[slot] = row + 1
${body.python}`,
    go: `capacity := size + size + 1
keys := make([]string, size)
heads := make([]int, capacity)
links := make([]int, size)
for row := size - 1; row >= 0; row-- {
    entry := ordered(words[row])
    slot := bucket(entry, capacity)
    keys[row] = entry
    links[row] = heads[slot]
    heads[slot] = row + 1
}
${body.go}`,
    rust: `let capacity = size * 2 + 1;
let mut keys = vec![String::new(); size as usize];
let mut heads = vec![0; capacity as usize];
let mut links = vec![0; size as usize];
let mut row = size;
while row > 0 {
    row -= 1;
    let key = ordered(&words[row as usize]);
    let slot = bucket(&key, capacity);
    keys[row as usize] = key;
    links[row as usize] = heads[slot as usize];
    heads[slot as usize] = row + 1;
}
${body.rust}`,
  };
}

const largest = {
  pageid: 1392,
  revision: 420329,
  count: 6,
  words: [
    'ab',
    'ba',
    'abc',
    'cab',
    'bac',
    'aab',
    'aba',
    'baa',
    'bbb',
    'bba',
    'bab',
    '🦊e',
    'e🦊',
  ],
  more: ['a', 'bbb', 'åä', 'äå', 'äa', 'ëå', 'åë'],
  matches(entries) {
    const groups = [...classes(entries).values()];
    const high = groups.reduce((n, group) => Math.max(n, group.length), 2);
    return groups
      .filter((group) => group.length === high)
      .map((group) => group.join(' '));
  },
  ...indexed({
    javascript: `let best = 2;
const counts = new Array(size).fill(0);
for (let i = 0; i < size; i++) {
  let count = 1;
  let link = links[i];
  while (link > 0) {
    if (keys[link - 1] === keys[i]) count++;
    link = links[link - 1];
  }
  counts[i] = count;
  if (count > best) best = count;
}
for (let first = 0; first < size; first++) {
  if (counts[first] === best) {
    let line = words[first];
    let cursor = links[first];
    while (cursor > 0) {
      if (keys[cursor - 1] === keys[first]) {
        line += " " + words[cursor - 1];
      }
      cursor = links[cursor - 1];
    }
    console.log(line);
  }
}`,
    python: `largest = 2
groups = [""] * size
counts = [0] * size
for i in range(size):
    line = words[i]
    n = 1
    j = links[i] - 1
    while j >= 0:
        if keys[i] == keys[j]:
            n += 1
            line += " " + words[j]
        j = links[j] - 1
    if n >= largest:
        largest = n
        counts[i] = n
        groups[i] = line
for index in range(size):
    if counts[index] == largest:
        print(groups[index])`,
    go: `best := 2
sizes := make([]int, size)
for i := size - 1; i >= 0; i-- {
    j := links[i] - 1
    for j >= 0 && keys[j] != keys[i] {
        j = links[j] - 1
    }
    n := 1
    if j >= 0 {
        n += sizes[j]
    }
    sizes[i] = n
    if n > best {
        best = n
    }
}
for start := 0; start < size; start++ {
    if sizes[start] == best {
        group := words[start]
        pos := links[start] - 1
        for pos >= 0 {
            if keys[pos] == keys[start] {
                group += " " + words[pos]
            }
            pos = links[pos] - 1
        }
        fmt.Println(group)
    }
}`,
    rust: `let mut best = 2;
let mut sizes = vec![0; size as usize];
for i in 0..size {
    let mut n = 1;
    let mut pos = links[i as usize];
    while pos != 0 {
        let index = pos - 1;
        if keys[index as usize] == keys[i as usize] {
            n += 1;
        }
        pos = links[index as usize];
    }
    if n >= best {
        sizes[i as usize] = n;
        best = n;
    }
}
for first in 0..size {
    if sizes[first as usize] == best {
        let mut line = words[first as usize].clone();
        let mut j = links[first as usize] - 1;
        while j >= 0 {
            if keys[j as usize] == keys[first as usize] {
                line = format!("{} {}", line, words[j as usize]);
            }
            j = links[j as usize] - 1;
        }
        println!("{}", line);
    }
}`,
  }),
};

const deranged = {
  pageid: 7030,
  revision: 419515,
  count: 1,
  words: [
    'ab',
    'ba',
    'abc',
    'cab',
    'abab',
    'baba',
    'listen',
    'silent',
    'abac',
    'acba',
    'abcd',
    'dcba',
  ],
  more: ['a', 'aba', 'baa', 'aab', 'åßø', 'øåß', '🦊e', 'e🦊'],
  matches(entries) {
    const groups = classes(entries);
    let best = 0;
    let pair;
    for (const word of entries) {
      const letters = [...word];
      if (letters.length > best) {
        const partner = groups.get(signature(word)).find((candidate) => {
          const other = [...candidate];
          return letters.every((letter, i) => letter !== other[i]);
        });
        if (partner) {
          pair = `${word} ${partner}`;
          best = letters.length;
        }
      }
    }
    return pair ? [pair] : [];
  },
  ...indexed({
    javascript: `let best = 0;
let pair = "";
for (let i = 0; i < size; i++) {
  const left = words[i];
  const n = ut_scalar_length(left);
  let link = links[i];
  while (link > 0 && n > best) {
    const j = link - 1;
    if (keys[i] === keys[j]) {
      const right = words[j];
      let p = 0;
      while (p < n && ut_scalar_at(left, p) !== ut_scalar_at(right, p)) {
        p++;
      }
      if (p === n) {
        pair = left + " " + right;
        best = n;
      }
    }
    link = links[j];
  }
}
if (best > 0) console.log(pair);`,
    python: `length = 0
result = ""
for index in range(size):
    n = ut_scalar_length(words[index])
    other = links[index] - 1
    while n > length and other >= 0:
        if keys[other] == keys[index]:
            overlap = 0
            for k in range(n):
                if ut_scalar_at(words[index], k) == ut_scalar_at(words[other], k):
                    overlap += 1
            if overlap == 0:
                length = n
                result = words[index] + " " + words[other]
        other = links[other] - 1
if result != "":
    print(result)`,
    go: `longest := 0
pair := ""
for i := 0; i < size; i++ {
    word := words[i]
    width := ut_scalar_length(word)
    j := links[i] - 1
    for j >= 0 && width > longest {
        if keys[j] == keys[i] {
            pos := width - 1
            for pos >= 0 && ut_scalar_at(word, pos) != ut_scalar_at(words[j], pos) {
                pos--
            }
            if pos < 0 {
                pair = word + " " + words[j]
                longest = width
            }
        }
        j = links[j] - 1
    }
}
if longest > 0 {
    fmt.Println(pair)
}`,
    rust: `let mut best = 0;
let mut result = String::new();
for i in 0..size {
    let n = ut_scalar_length(&words[i as usize]);
    let mut link = links[i as usize];
    while n > best && link > 0 {
        let j = link - 1;
        if keys[i as usize] == keys[j as usize] {
            let mut different = 0;
            for k in 0..n {
                if ut_scalar_at(&words[i as usize], k) != ut_scalar_at(&words[j as usize], k) {
                    different += 1;
                }
            }
            if different == n {
                best = n;
                result = format!("{} {}", words[i as usize], words[j as usize]);
            }
        }
        link = links[j as usize];
    }
}
if best > 0 {
    println!("{}", result);
}`,
  }),
};

// Maximize the shorter word in a two-word phrase. Break ties in file
// order. Repeated use of a word is allowed. Seeds are lowercase words.
const seeds = ['purefox', 'schoolmaster', 'listen', 'redred'];
const generator = {
  pageid: 14324,
  revision: 420328,
  count: 4,
  files: { 'seeds.txt': seeds.join('\n') },
  words: [
    'pure',
    'fox',
    'expo',
    'fur',
    'ex',
    'purfo',
    'master',
    'school',
    'listen',
    'silent',
    'in',
    'tile',
    'set',
    'slit',
    'tin',
    'sel',
    'red',
    'der',
  ],
  more: [
    'a',
    'ten',
    'lis',
    'fox',
    'puree',
    'read',
    'redder',
    'tinsel',
    'it',
    'lens',
  ],
  matches(entries) {
    const groups = classes(entries);
    const rows = [];
    for (const seed of seeds) {
      let best = 0;
      let phrase;
      for (const first of entries) {
        const length = [...first].length;
        if (length <= best || length * 2 > seed.length) {
          continue;
        }
        const rest = [...seed];
        for (const char of first) {
          const index = rest.indexOf(char);
          if (index >= 0) {
            rest.splice(index, 1);
          }
        }
        if (rest.length + length !== seed.length) {
          continue;
        }
        const second = groups.get(rest.sort().join(''))?.[0];
        if (second) {
          best = length;
          phrase = `${seed} -> ${first} ${second}`;
        }
      }
      if (phrase) {
        rows.push(phrase);
      }
    }
    return rows;
  },
  ...indexed({
    javascript: `const seeds = readFileLines("seeds.txt");
for (let s = 0; s < seeds.length; s++) {
  const seed = ordered(seeds[s]);
  const width = ut_scalar_length(seed);
  let best = 0;
  let phrase = "";
  for (let i = 0; i < size; i++) {
    const candidate = keys[i];
    const n = ut_scalar_length(candidate);
    if (n > best && 2 * n <= width) {
      let rest = "";
      let j = 0;
      for (let k = 0; k < width; k++) {
        const letter = ut_scalar_at(seed, k);
        if (j < n && letter === ut_scalar_at(candidate, j)) {
          j++;
        } else {
          rest += letter;
        }
      }
      if (j === n) {
        let link = heads[bucket(rest, capacity)];
        while (link > 0 && keys[link - 1] !== rest) {
          link = links[link - 1];
        }
        if (link > 0) {
          best = n;
          phrase = seeds[s] + " -> " + words[i] + " " + words[link - 1];
        }
      }
    }
  }
  if (best > 0) console.log(phrase);
}`,
    python: `seeds = read_file_lines("seeds.txt")
for s in range(len(seeds)):
    seed = seeds[s]
    width = ut_scalar_length(seed)
    answer = ""
    best = 0
    for i in range(size):
        n = ut_scalar_length(words[i])
        if n <= width // 2 and n > best:
            rest = seed
            j = 0
            while j < n:
                char = ut_scalar_at(words[i], j)
                p = 0
                end = ut_scalar_length(rest)
                while p < end and ut_scalar_at(rest, p) != char:
                    p += 1
                if p == end:
                    j = n + 1
                else:
                    rest = ut_scalar_slice(rest, 0, p) + ut_scalar_slice(rest, p + 1, end)
                    j += 1
            if j == n:
                match_key = ordered(rest)
                other = heads[bucket(match_key, capacity)] - 1
                while other >= 0 and keys[other] != match_key:
                    other = links[other] - 1
                if other >= 0:
                    answer = seed + " -> " + words[i] + " " + words[other]
                    best = n
    if answer != "":
        print(answer)`,
    go: `seeds := utReadFileLines("seeds.txt")
for s := 0; s < len(seeds); s++ {
    seed := ordered(seeds[s])
    n := ut_scalar_length(seed)
    longest := 0
    result := ""
    for i := 0; i < size; i++ {
        width := ut_scalar_length(keys[i])
        if width > longest && width * 2 <= n {
            rest := ""
            pos := width - 1
            for k := n - 1; k >= 0; k-- {
                c := ut_scalar_at(seed, k)
                if pos >= 0 && ut_scalar_at(keys[i], pos) == c {
                    pos--
                } else {
                    rest = c + rest
                }
            }
            if pos < 0 {
                start := bucket(rest, capacity)
                j := heads[start] - 1
                for j >= 0 && keys[j] != rest {
                    j = links[j] - 1
                }
                if j >= 0 {
                    longest = width
                    result = seeds[s] + " -> " + words[i] + " " + words[j]
                }
            }
        }
    }
    if longest != 0 {
        fmt.Println(result)
    }
}`,
    rust: `let seeds = read_file_lines("seeds.txt");
for s in 0..seeds.len() as i64 {
    let seed = ordered(&seeds[s as usize]);
    let width = ut_scalar_length(&seed);
    let mut best = 0;
    let mut answer = String::new();
    for i in 0..size {
        let n = ut_scalar_length(&keys[i as usize]);
        if best < n && n <= width / 2 {
            let mut j = 0;
            let mut rest = String::new();
            for p in 0..width {
                let letter = ut_scalar_at(&seed, p);
                if j < n && ut_scalar_at(&keys[i as usize], j) == letter {
                    j += 1;
                } else {
                    rest.push_str(&letter);
                }
            }
            if j == n {
                let slot = bucket(&rest, capacity);
                let mut link = heads[slot as usize];
                while link > 0 && keys[(link - 1) as usize] != rest {
                    link = links[(link - 1) as usize];
                }
                if link > 0 {
                    best = n;
                    answer = format!("{} -> {} {}", seeds[s as usize], words[i as usize], words[(link - 1) as usize]);
                }
            }
        }
    }
    if answer != "" {
        println!("{}", answer);
    }
}`,
  }),
};
export const anagramTasks = [largest, deranged, generator];
