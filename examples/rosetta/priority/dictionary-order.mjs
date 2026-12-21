// On the pinned lowercase input a stable length sort preserves lexical
// order. Use the same rule for mixed case files sorted by folded spelling.
function classify(word) {
  const counts = new Map();
  for (const letter of word.toLowerCase()) {
    counts.set(letter, (counts.get(letter) ?? 0) + 1);
  }
  const different = new Set(counts.values());
  return different.size === 1 ? counts.values().next().value : 0;
}

const isograms = {
  pageid: 14303,
  revision: 417392,
  count: 65,
  words: [
    'aA',
    'abc',
    'abcdefghij',
    'abcdefghijk',
    'atmospheric',
    'caucasus',
    'iii',
    'intestines',
    'nononO',
    'zipper',
  ],
  more: [
    'abcabc',
    'abcdefghijklm',
    'abcdefghijklmn',
    'aeiouaeiou',
    'banana',
    'diversity',
    'esophagus',
    'GoGo',
    'letter',
    'noon',
    'ZooZ',
  ],
  matches(entries) {
    return entries
      .map((word) => ({ word, n: classify(word) }))
      .filter(({ n, word }) => n > 1 || (n === 1 && word.length > 10))
      .sort(
        (a, b) =>
          b.n - a.n ||
          b.word.length - a.word.length ||
          (a.word.toLowerCase() < b.word.toLowerCase()
            ? -1
            : Number(a.word.toLowerCase() > b.word.toLowerCase()))
      )
      .map(({ word, n }) => `${n} ${word}`);
  },
  javascript: `const ranks = new Array(size).fill(0);
const rows = new Array(size).fill(0);
let count = 0;
for (let r = 0; r < size; r++) {
  const raw = words[r];
  const width = ut_scalar_length(raw);
  let word = "";
  for (let i = 0; i < width; i++) {
    let ch = ut_scalar_at(raw, i);
    if (ut_scalar_compare(ch, "A") >= 0 && ut_scalar_compare(ch, "Z") <= 0) {
      let offset = 0;
      while (ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", offset) !== ch) {
        offset++;
      }
      ch = ut_scalar_at("abcdefghijklmnopqrstuvwxyz", offset);
    }
    word += ch;
  }
  let n = 0;
  let valid = 1;
  for (let j = 0; j < width; j++) {
    const key = ut_scalar_at(word, j);
    let frequency = 0;
    for (let k = 0; k < width; k++) {
      if (ut_scalar_at(word, k) === key) frequency++;
    }
    if (j === 0) n = frequency;
    if (n !== frequency) valid = 0;
  }
  if (valid === 1 && (n > 1 || width > 10)) {
    let pos = count;
    while (pos > 0 && (ranks[pos - 1] < n || (ranks[pos - 1] === n && ut_scalar_length(words[rows[pos - 1]]) < width))) {
      ranks[pos] = ranks[pos - 1];
      rows[pos] = rows[pos - 1];
      pos--;
    }
    ranks[pos] = n;
    rows[pos] = r;
    count++;
  }
}
for (let p = 0; p < count; p++) {
  const copies = ranks[p];
  const original = words[rows[p]];
  console.log(\`\${copies} \${original}\`);
}`,
  python: `frequency = [0] * size
longest = 0
greatest = 0
for r in range(size):
    raw = words[r]
    n = ut_scalar_length(raw)
    word = ""
    for i in range(n):
        letter = ut_scalar_at(raw, i)
        if ut_scalar_compare(letter, "A") >= 0 and ut_scalar_compare(letter, "Z") <= 0:
            at = 0
            while ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", at) != letter:
                at += 1
            letter = ut_scalar_at("abcdefghijklmnopqrstuvwxyz", at)
        word += letter
    low = n
    high = 0
    for j in range(n):
        key = ut_scalar_at(word, j)
        hits = 0
        for k in range(n):
            if key == ut_scalar_at(word, k):
                hits += 1
        if hits < low:
            low = hits
        if hits > high:
            high = hits
    if low == high and (low > 1 or n > 10):
        frequency[r] = low
        if n > longest:
            longest = n
        if low > greatest:
            greatest = low
for copies in range(greatest, 0, -1):
    for width in range(longest, 0, -1):
        for row in range(size):
            if frequency[row] == copies and ut_scalar_length(words[row]) == width:
                original = words[row]
                print(f"{copies} {original}")`,
  go: `rows := make([]int, size)
total := 0
levels := make([]int, size)
for r := 0; r < size; r++ {
    raw := words[r]
    length := ut_scalar_length(raw)
    word := ""
    for i := 0; i < length; i++ {
        letter := ut_scalar_at(raw, i)
        if ut_scalar_compare(letter, "A") >= 0 && ut_scalar_compare(letter, "Z") <= 0 {
            for a := 0; a < 26; a++ {
                if letter == ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", a) {
                    letter = ut_scalar_at("abcdefghijklmnopqrstuvwxyz", a)
                }
            }
        }
        word += letter
    }
    repeats := 0
    j := 0
    for j < length && repeats >= 0 {
        hits := 0
        target := ut_scalar_at(word, j)
        for k := 0; k < length; k++ {
            if target == ut_scalar_at(word, k) {
                hits++
            }
        }
        if j == 0 {
            repeats = hits
        } else if hits != repeats {
            repeats = -1
        }
        j++
    }
    if repeats > 1 || (repeats == 1 && length >= 11) {
        levels[r] = repeats
        rows[total] = r
        total++
    }
}
for p := 0; p < total; p++ {
    best := p
    for q := p + 1; q < total; q++ {
        x := rows[q]
        y := rows[best]
        if levels[x] > levels[y] || (levels[x] == levels[y] && ut_scalar_length(words[x]) > ut_scalar_length(words[y])) {
            best = q
        }
    }
    index := rows[best]
    for best > p {
        rows[best] = rows[best - 1]
        best--
    }
    rows[p] = index
    fmt.Printf("%d %s\\n", levels[index], words[index])
}`,
  rust: `let mut rank = vec![0; size as usize];
let mut peak = 0;
let mut length = 0;
for r in 0..size {
    let raw = words[r as usize].clone();
    let n = ut_scalar_length(&raw);
    let mut word = String::new();
    for i in 0..n {
        let ch = ut_scalar_at(&raw, i);
        if ut_scalar_compare(&ch, "A") >= 0 && ut_scalar_compare(&ch, "Z") <= 0 {
            let mut j = 25;
            while ch != ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", j) {
                j -= 1;
            }
            word.push_str(&ut_scalar_at("abcdefghijklmnopqrstuvwxyz", j));
        } else {
            word.push_str(&ch);
        }
    }
    let mut copies = 0;
    for k in 0..n {
        let letter = ut_scalar_at(&word, k);
        let mut hits = 0;
        for pos in 0..n {
            if ut_scalar_at(&word, pos) == letter {
                hits += 1;
            }
        }
        if k == 0 {
            copies = hits;
        } else if hits != copies {
            copies = 0;
        }
    }
    if copies > 1 || (copies == 1 && n > 10) {
        rank[r as usize] = copies;
        if copies > peak {
            peak = copies;
        }
        if n > length {
            length = n;
        }
    }
}
while peak > 0 {
    let mut width = length;
    while width > 0 {
        for row in 0..size {
            if rank[row as usize] == peak && ut_scalar_length(&words[row as usize]) == width {
                println!("{} {}", peak, words[row as usize]);
            }
        }
        width -= 1;
    }
    peak -= 1;
}`,
};

function root(value) {
  let total = value;
  while (total > 9) {
    total = [...String(total)].reduce((sum, digit) => sum + Number(digit), 0);
  }
  return total;
}

const hex = {
  pageid: 13981,
  revision: 417364,
  count: 41,
  words: [
    'abed',
    'ace',
    'bad',
    'bade',
    'bead',
    'beef',
    'cafe',
    'caged',
    'dead',
    'fade',
    'feed',
    'ffe1',
  ],
  more: [
    'abc',
    'aaaa',
    'aabc',
    'abcdef',
    'abcf',
    'beaded',
    'cab',
    'ffff',
    'zzzz',
  ],
  matches(entries) {
    const matches = entries
      .filter((word) => /^[a-f]{4,}$/u.test(word))
      .map((word) => {
        const value = Number.parseInt(word, 16);
        return { word, value, sum: root(value) };
      });
    const distinct = matches.filter(({ word }) => new Set(word).size >= 4);
    const display = (rows) => [
      ...rows.map(({ word, value, sum }) => `${word} ${value} ${sum}`),
      String(rows.length),
    ];
    return [
      ...display(matches.sort((a, b) => a.sum - b.sum)),
      ...display(distinct.sort((a, b) => b.value - a.value)),
    ];
  },
  javascript: `const values = new Array(size).fill(0);
const roots = new Array(size).fill(0);
const order = new Array(size).fill(0);
let count = 0;
let distinct = 0;
for (let r = 0; r < size; r++) {
  const word = words[r];
  const n = ut_scalar_length(word);
  if (n >= 4) {
    const seen = new Array(6).fill(0);
    let used = 0;
    let value = 0;
    let i = 0;
    let valid = 1;
    while (i < n && valid === 1) {
      const ch = ut_scalar_at(word, i);
      let digit = 0;
      while (digit < 6 && ut_scalar_at("abcdef", digit) !== ch) {
        digit++;
      }
      if (digit === 6) {
        valid = 0;
      } else {
        value = value * 16 + 10 + digit;
        if (seen[digit] === 0) used++;
        seen[digit] = 1;
      }
      i++;
    }
    if (valid === 1) {
      count++;
      values[r] = value;
      roots[r] = 1 + (value - 1) % 9;
      if (used >= 4) {
        let pos = distinct;
        while (pos > 0 && values[order[pos - 1]] < value) {
          order[pos] = order[pos - 1];
          pos--;
        }
        order[pos] = r;
        distinct++;
      }
    }
  }
}
for (let sum = 1; sum < 10; sum++) {
  for (let j = 0; j < size; j++) {
    if (roots[j] === sum) {
      const name = words[j];
      const decimal = values[j];
      console.log(\`\${name} \${decimal} \${sum}\`);
    }
  }
}
console.log(count);
for (let k = 0; k < distinct; k++) {
  const row = order[k];
  const entry = words[row];
  const number = values[row];
  const result = roots[row];
  console.log(\`\${entry} \${number} \${result}\`);
}
console.log(distinct);`,
  python: `numbers = [0] * size
roots = [0] * size
chosen = [0] * size
count = 0
total = 0
for r in range(size):
    word = words[r]
    n = ut_scalar_length(word)
    if n > 3:
        used = [0] * 6
        value = 0
        for i in range(n):
            ch = ut_scalar_at(word, i)
            digit = -1
            for j in range(6):
                if ch == ut_scalar_at("abcdef", j):
                    digit = j
            if digit < 0:
                value = -1
            elif value >= 0:
                value = 16 * value + digit + 10
                used[digit] = 1
        if value > 0:
            numbers[r] = value
            count += 1
            reduced = value
            while reduced >= 10:
                subtotal = 0
                while reduced > 0:
                    subtotal += reduced % 10
                    reduced = reduced // 10
                reduced = subtotal
            roots[r] = reduced
            different = 0
            for k in range(6):
                different += used[k]
            if different > 3:
                chosen[r] = value
                total += 1
for d in range(1, 10):
    for p in range(size):
        if roots[p] == d:
            name = words[p]
            number = numbers[p]
            print(f"{name} {number} {d}")
print(count)
for q in range(total):
    best = 0
    for pos in range(size):
        if chosen[pos] > chosen[best]:
            best = pos
    original = words[best]
    decimal = numbers[best]
    final = roots[best]
    print(f"{original} {decimal} {final}")
    chosen[best] = 0
print(total)`,
  go: `values := make([]int, size)
roots := make([]int, size)
rows := make([]int, size)
matches := 0
selected := 0
for r := 0; r < size; r++ {
    word := words[r]
    n := ut_scalar_length(word)
    if n >= 4 {
        marks := make([]int, 6)
        different := 0
        number := 0
        valid := 1
        for i := 0; i < n; i++ {
            ch := ut_scalar_at(word, i)
            j := 5
            for j >= 0 && ch != ut_scalar_at("abcdef", j) {
                j--
            }
            if j < 0 {
                valid = 0
            } else {
                if marks[j] == 0 {
                    different++
                    marks[j] = 1
                }
                number = number * 16 + j + 10
            }
        }
        if valid == 1 {
            values[r] = number
            matches++
            roots[r] = number % 9
            if roots[r] == 0 {
                roots[r] = 9
            }
            if different >= 4 {
                rows[selected] = r
                selected++
            }
        }
    }
}
for d := 1; d <= 9; d++ {
    for k := 0; k < size; k++ {
        if roots[k] == d {
            fmt.Printf("%s %d %d\\n", words[k], values[k], d)
        }
    }
}
fmt.Println(matches)
for p := 0; p < selected; p++ {
    for q := p + 1; q < selected; q++ {
        if values[rows[q]] > values[rows[p]] {
            swap := rows[q]
            rows[q] = rows[p]
            rows[p] = swap
        }
    }
    row := rows[p]
    fmt.Printf("%s %d %d\\n", words[row], values[row], roots[row])
}
fmt.Println(selected)`,
  rust: `let mut values = vec![0; size as usize];
let mut sums = vec![0; size as usize];
let mut distinct = vec![0; size as usize];
let mut hits = 0;
let mut kept = 0;
for r in 0..size {
    let word = words[r as usize].clone();
    let n = ut_scalar_length(&word);
    if n > 3 {
        let mut used = vec![0; 6];
        let mut number = 0;
        let mut valid = 1;
        for i in 0..n {
            let letter = ut_scalar_at(&word, i);
            let mut found = 0;
            for k in 0..6 {
                if letter == ut_scalar_at("abcdef", k) {
                    number = number * 16 + 10 + k;
                    used[k as usize] = 1;
                    found = 1;
                }
            }
            if found == 0 {
                valid = 0;
            }
        }
        if valid == 1 {
            hits += 1;
            values[r as usize] = number;
            sums[r as usize] = (number - 1) % 9 + 1;
            let mut types = 0;
            for j in 0..6 {
                types += used[j as usize];
            }
            if types >= 4 {
                distinct[r as usize] = number;
                kept += 1;
            }
        }
    }
}
for d in 1..10 {
    for row in 0..size {
        if sums[row as usize] == d {
            println!("{} {} {}", words[row as usize], values[row as usize], d);
        }
    }
}
println!("{}", hits);
let mut remaining = kept;
while remaining > 0 {
    let mut best = 0;
    for pos in 0..size {
        if distinct[pos as usize] > distinct[best as usize] {
            best = pos;
        }
    }
    println!("{} {} {}", words[best as usize], values[best as usize], sums[best as usize]);
    distinct[best as usize] = 0;
    remaining -= 1;
}
println!("{}", kept);`,
};

export const orderedResults = [isograms, hex];
