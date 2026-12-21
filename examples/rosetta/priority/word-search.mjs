// Nine rows of three triples and a final pair of four-letter words leave
// eleven cells. Move the single gap along each row and split the final two.
function matches(entries) {
  const clean = [
    ...new Set(entries.filter((word) => /^[a-z]{3,4}$/u.test(word))),
  ];
  const short = clean.filter((word) => word.length === 3).slice(0, 27);
  const long = clean.filter((word) => word.length === 4).slice(0, 2);
  if (short.length !== 27 || long.length !== 2) {
    return [];
  }
  const grid = Array.from({ length: 10 }, () => Array(10).fill(''));
  const solution = [];
  for (const [index, word] of [...short, ...long].entries()) {
    const y = Math.floor(index / 3);
    const group = index % 3;
    const left =
      y === 9 ? 1 + group * 5 : group * 3 + Number(group >= (y + 1) % 4);
    const right = left + word.length - 1;
    const [start, end] = index % 2 === 0 ? [left, right] : [right, left];
    for (const [i, letter] of [...word].entries()) {
      grid[y][start + Math.sign(end - start) * i] = letter;
    }
    solution.push([word, start, y, end, y].join(' '));
  }
  const message = [...'ROSETTACODE'];
  return [
    ...grid.map((row) => row.map((ch) => ch || message.shift()).join('')),
    ...solution,
  ];
}

const list =
  'ant bee cat dog eel fox gnu hen imp jay kit log map net oak pie red sun tea use van web yak zoo cup dew egg rock pool'.split(
    ' '
  );

export const wordSearch = {
  pageid: 11057,
  revision: 417735,
  count: 39,
  words: ['a', 'an', 'ANT', 'a-b', 'éon', 'a2c', 'cat', 'abcde', ...list],
  more: ['add', 'bath', 'bat', 'good', '1st', 'bad!', ...list.slice(2), 'dog'],
  matches,
  javascript: `const chosen = new Array(29).fill(0);
let triples = 0;
let quads = 0;
let row = 0;
while (row < size && (triples < 27 || quads < 2)) {
  const candidate = words[row];
  const width = ut_scalar_length(candidate);
  if ((width === 3 && triples < 27) || (width === 4 && quads < 2)) {
    let ok = 1;
    for (let k = 0; k < width; k++) {
      const ch = ut_scalar_at(candidate, k);
      if (ut_scalar_compare(ch, "a") < 0 || ut_scalar_compare(ch, "z") > 0) {
        ok = 0;
      }
    }
    for (let k = 0; k < 29; k++) {
      if ((k < triples || (k >= 27 && k < 27 + quads)) && words[chosen[k]] === candidate) {
        ok = 0;
      }
    }
    if (ok === 1) {
      if (width === 3) {
        chosen[triples] = row;
        triples++;
      } else {
        chosen[27 + quads] = row;
        quads++;
      }
    }
  }
  row++;
}
if (triples === 27 && quads === 2) {
  const message = "ROSETTACODE";
  const starts = new Array(29).fill(0);
  const ends = new Array(29).fill(0);
  let index = 0;
  let next = 0;
  for (let y = 0; y < 10; y++) {
    let x = 0;
    let line = "";
    while (x < 10) {
      if ((y < 9 && x === 3 * ((y + 1) % 4)) || (y === 9 && x % 5 === 0)) {
        line += ut_scalar_at(message, next);
        next++;
        x++;
      } else {
        const word = words[chosen[index]];
        const length = ut_scalar_length(word);
        starts[index] = x;
        ends[index] = x + length - 1;
        if (index % 2 === 1) {
          starts[index] = x + length - 1;
          ends[index] = x;
        }
        for (let offset = 0; offset < length; offset++) {
          let pos = offset;
          if (index % 2 === 1) {
            pos = length - 1 - offset;
          }
          line += ut_scalar_at(word, pos);
        }
        x += length;
        index++;
      }
    }
    console.log(line);
  }
  for (let i = 0; i < 29; i++) {
    const level = Math.floor(i / 3);
    const result = words[chosen[i]];
    const first = starts[i];
    const last = ends[i];
    console.log(\`\${result} \${first} \${level} \${last} \${level}\`);
  }
}`,
  python: `slots = [0] * 29
total = 0
for length in range(3, 5):
    quota = 27
    if length == 4:
        quota = 2
    i = 0
    while i < size and quota > 0:
        item = words[i]
        if ut_scalar_length(item) == length:
            accepted = 1
            for j in range(length):
                letter = ut_scalar_at(item, j)
                if ut_scalar_compare(letter, "a") < 0 or ut_scalar_compare(letter, "z") > 0:
                    accepted = 0
            for j in range(total):
                if words[slots[j]] == item:
                    accepted = 0
            if accepted == 1:
                slots[total] = i
                total += 1
                quota -= 1
        i += 1
if total == 29:
    message = "ROSETTACODE"
    for y in range(10):
        gap = (y + 1) % 4
        blocks = 3
        if y == 9:
            blocks = 2
        line = ""
        for part in range(blocks):
            if y == 9:
                line += ut_scalar_at(message, 9 + part)
            else:
                if part == gap:
                    line += ut_scalar_at(message, y)
            number = 3 * y + part
            word = words[slots[number]]
            if number % 2 == 0:
                line += word
            else:
                position = ut_scalar_length(word)
                while position > 0:
                    position -= 1
                    line += ut_scalar_at(word, position)
        if y < 9 and gap == 3:
            line += ut_scalar_at(message, y)
        print(line)
    for k in range(29):
        level = k // 3
        col = k % 3
        found = words[slots[k]]
        x = col * 3
        if col >= (level + 1) % 4:
            x += 1
        if level == 9:
            x = col * 5 + 1
        end = x + ut_scalar_length(found) - 1
        if k % 2 == 0:
            print(f"{found} {x} {level} {end} {level}")
        else:
            print(f"{found} {end} {level} {x} {level}")`,
  go: `selected := make([]int, 29)
small := 0
large := 0
for r := 0; r < size; r++ {
    word := words[r]
    n := ut_scalar_length(word)
    if (n == 3 && small < 27) || (n == 4 && large < 2) {
        count := 0
        for p := 0; p < n; p++ {
            c := ut_scalar_at(word, p)
            if ut_scalar_compare(c, "a") >= 0 && ut_scalar_compare(c, "z") <= 0 {
                count++
            }
        }
        duplicate := 0
        for k := 0; k < small; k++ {
            if words[selected[k]] == word {
                duplicate++
            }
        }
        for k := 0; k < large; k++ {
            if words[selected[27 + k]] == word {
                duplicate++
            }
        }
        if count == n && duplicate == 0 {
            if n == 4 {
                selected[27 + large] = r
                large++
            } else {
                selected[small] = r
                small++
            }
        }
    }
}
if small + large == 29 {
    hidden := "ROSETTACODE"
    for pass := 0; pass < 2; pass++ {
        cursor := 0
        for y := 0; y < 10; y++ {
            row := ""
            col := 0
            for col < 10 {
                if (y == 9 && (col == 0 || col == 5)) || (y < 9 && col == ((y + 1) % 4) * 3) {
                    row += ut_scalar_at(hidden, cursor)
                    cursor++
                    col++
                } else {
                    i := 3 * y + col / 3
                    if y == 9 {
                        i = 27 + col / 5
                    }
                    entry := words[selected[i]]
                    width := ut_scalar_length(entry)
                    left := col
                    right := col + width - 1
                    if i % 2 == 1 {
                        left = right
                        right = col
                    }
                    if pass == 1 {
                        fmt.Printf("%s %d %d %d %d\\n", entry, left, y, right, y)
                    }
                    for j := 0; j < width; j++ {
                        if i % 2 == 0 {
                            row += ut_scalar_at(entry, j)
                        } else {
                            row += ut_scalar_at(entry, width - j - 1)
                        }
                    }
                    col += width
                }
            }
            if pass == 0 {
                fmt.Println(row)
            }
        }
    }
}`,
  rust: `let mut slots = vec![0; 29];
let mut taken = 0;
for width in 3..5 {
    let mut left = 2;
    if width == 3 {
        left = 27;
    }
    let mut k = 0;
    while k < size && left > 0 {
        let entry = words[k as usize].clone();
        if ut_scalar_length(&entry) == width {
            let mut j = 0;
            let mut bad = 0;
            while j < width {
                let c = ut_scalar_at(&entry, j);
                if ut_scalar_compare(&c, "a") < 0 || ut_scalar_compare(&c, "z") > 0 {
                    bad += 1;
                }
                j += 1;
            }
            for p in 0..taken {
                if words[slots[p as usize] as usize] == entry {
                    bad += 1;
                }
            }
            if bad == 0 {
                slots[taken as usize] = k;
                taken += 1;
                left -= 1;
            }
        }
        k += 1;
    }
}
if taken == 29 {
    let message = "ROSETTACODE";
    let mut start = vec![0; 29];
    let mut stop = vec![0; 29];
    let mut line = String::new();
    for i in 0..29 {
        let y = i / 3;
        let part = i % 3;
        if y == 9 {
            line.push_str(&ut_scalar_at(message, y + part));
        } else {
            if part == (y + 1) % 4 {
                line.push_str(&ut_scalar_at(message, y));
            }
        }
        let word = words[slots[i as usize] as usize].clone();
        let n = ut_scalar_length(&word);
        let x = ut_scalar_length(&line);
        if i % 2 == 0 {
            start[i as usize] = x;
            stop[i as usize] = x + n - 1;
            line.push_str(&word);
        } else {
            start[i as usize] = x + n - 1;
            stop[i as usize] = x;
            for j in 0..n {
                line.push_str(&ut_scalar_at(&word, n - j - 1));
            }
        }
        if y < 9 && part == 2 && (y + 1) % 4 == 3 {
            line.push_str(&ut_scalar_at(message, y));
        }
        if ut_scalar_length(&line) == 10 {
            println!("{}", line);
            line = String::new();
        }
    }
    for i in 0..29 {
        let key = words[slots[i as usize] as usize].clone();
        let y = i / 3;
        let a = start[i as usize];
        let b = stop[i as usize];
        println!("{} {} {} {} {}", key, a, y, b, y);
    }
}`,
};
