import { indexed } from './word-anagrams.mjs';

// The reference checks containment directly by crossing out one matching
// tile at a time. Filter by alphabet first to avoid comparing every pair.
function fits(word, tiles) {
  let left = tiles;
  for (const letter of word) {
    if (!left.includes(letter)) {
      return false;
    }
    left = left.replace(letter, '');
  }
  return true;
}

function matches(entries) {
  const valid = entries.filter((word) => /^[a-z]{3,9}$/u.test(word));
  const result = valid.filter(
    (word) => word.includes('k') && fits(word, 'ndeokgelw')
  );
  const grids = new Set(
    valid
      .filter((word) => word.length === 9)
      .map((word) => [...word].sort().join(''))
  );
  const masks = valid.map((word) =>
    [...word].reduce((mask, c) => mask | (1 << (c.charCodeAt(0) - 97)), 0)
  );
  let best = 0;
  let winners = [];
  for (const tiles of grids) {
    const scores = new Map([...tiles].map((letter) => [letter, 0]));
    let allowed = 0;
    for (const letter of tiles) {
      allowed |= 1 << (letter.charCodeAt(0) - 97);
    }
    for (let i = 0; i < valid.length; i++) {
      if ((masks[i] & ~allowed) === 0 && fits(valid[i], tiles)) {
        for (const letter of new Set(valid[i])) {
          scores.set(letter, scores.get(letter) + 1);
        }
      }
    }
    for (const [letter, score] of scores) {
      if (score > best) {
        best = score;
        winners = [];
      }
      if (score === best) {
        winners.push(`${tiles} ${letter} ${score}`);
      }
    }
  }
  return [...result, ...winners];
}

export const wheel = {
  pageid: 12953,
  revision: 416117,
  count: 19,
  words: [
    'knowledge',
    'ndeokgelw',
    'low',
    'knee',
    'eke',
    'know',
    'knew',
    'keen',
    'kneel',
    'knees',
    'knell',
    'ek',
    'keep',
    'keenly',
    'dog',
    'kkk',
    'keee',
    'kowledge',
    'knowledge!',
    'abc123xyz',
  ],
  more: [
    'abcdefghi',
    'abc',
    'bca',
    'cba',
    'abcabcdef',
    'abac',
    'zzzzzzzzz',
    'zzz',
    'zzzzyzzzy',
    'a-b',
    'ABCDEFGHI',
  ],
  matches,
  // Each nine-letter signature describes a wheel. Enumerate at most 2^9
  // subsets. For repeated tiles extend only subsets added by the previous
  // tile. A successful lookup adds each distinct center just once.
  ...indexed({
    javascript: `const pieces = new Array(512).fill("");
const codes = new Array(512).fill(0);
const previous = new Array(512).fill(0);
const centers = new Array(512).fill(0);
let best = 0;
let winners = "";
for (let i = 0; i < size; i++) {
  const tiles = keys[i];
  const n = ut_scalar_length(tiles);
  if (n >= 3 && n <= 9) {
    let next = 0;
    let hasK = 0;
    for (let j = 0; j < n; j++) {
      const ch = ut_scalar_at(tiles, j);
      if (ch === "k") hasK = 1;
      while (next < 9 && ut_scalar_at("deegklnow", next) !== ch) next++;
      next++;
    }
    if (hasK === 1 && next <= 9) console.log(words[i]);
  }
  if (n === 9 && ut_scalar_compare(ut_scalar_at(tiles, 0), "a") >= 0 && ut_scalar_compare(ut_scalar_at(tiles, 8), "z") <= 0) {
    let first = heads[bucket(tiles, capacity)] - 1;
    while (first < i && keys[first] !== tiles) first = links[first] - 1;
    if (i === first) {
      const totals = new Array(9).fill(0);
      let used = 1;
      let boundary = 0;
      let center = 0;
      for (let t = 0; t < 9; t++) {
        const letter = ut_scalar_at(tiles, t);
        const digit = bucket(letter, capacity);
        let start = 0;
        if (t > 0 && letter === ut_scalar_at(tiles, t - 1)) {
          start = boundary;
        } else {
          center = t;
        }
        boundary = used;
        for (let part = start; part < boundary; part++) {
          const key = pieces[part] + letter;
          const slot = (31 * codes[part] + digit) % capacity;
          pieces[used] = key;
          codes[used] = slot;
          centers[used] = center;
          previous[used] = part;
          if (start > 0) previous[used] = previous[part];
          if (ut_scalar_length(key) >= 3) {
            let item = heads[slot];
            let weight = 0;
            while (item > 0) {
              if (keys[item - 1] === key) weight++;
              item = links[item - 1];
            }
            if (weight > 0) {
              let at = used;
              while (at > 0) {
                totals[centers[at]] += weight;
                at = previous[at];
              }
            }
          }
          used++;
        }
      }
      for (let pos = 0; pos < 9; pos++) {
        const score = totals[pos];
        if (score > best) {
          best = score;
          winners = "";
        }
        if (score === best) {
          if (winners !== "") winners += "\\n";
          const middle = ut_scalar_at(tiles, pos);
          winners = \`\${winners}\${tiles} \${middle} \${score}\`;
        }
      }
    }
  }
}
if (winners !== "") console.log(winners);`,
    python: `best = 0
answers = ""
pieces = [""] * 512
places = [0] * 512
shorter = [0] * 512
hashes = [0] * 512
for i in range(size):
    grid = keys[i]
    width = ut_scalar_length(grid)
    if 3 <= width and width <= 9:
        p = width - 1
        found = 0
        for t in range(8, -1, -1):
            c = ut_scalar_at("deegklnow", t)
            if p >= 0 and ut_scalar_at(grid, p) == c:
                if c == "k":
                    found = 1
                p -= 1
        if p < 0 and found == 1:
            print(words[i])
    if width == 9 and ut_scalar_compare(ut_scalar_at(grid, 0), "a") >= 0 and ut_scalar_compare(ut_scalar_at(grid, 8), "z") <= 0:
        link = heads[bucket(grid, capacity)]
        while link > 0 and keys[link - 1] != grid:
            link = links[link - 1]
        if link == i + 1:
            scores = [0] * 9
            end = 1
            base = 0
            idx = 0
            last = ""
            for j in range(9):
                tile = ut_scalar_at(grid, j)
                value = bucket(tile, capacity)
                start = 0
                if last == tile:
                    start = base
                else:
                    idx = j
                base = end
                for a in range(start, base):
                    sub = pieces[a] + tile
                    address = (hashes[a] * 31 + value) % capacity
                    pieces[end] = sub
                    hashes[end] = address
                    places[end] = idx
                    if last == tile:
                        shorter[end] = shorter[a]
                    else:
                        shorter[end] = a
                    if ut_scalar_length(sub) > 2:
                        k = heads[address] - 1
                        while k >= 0:
                            if keys[k] == sub:
                                b = end
                                while b > 0:
                                    scores[places[b]] += 1
                                    b = shorter[b]
                            k = links[k] - 1
                    end += 1
                last = tile
            for h in range(9):
                count = scores[h]
                if count >= best:
                    if count > best:
                        answers = ""
                        best = count
                    elif answers != "":
                        answers += "\\n"
                    letter = ut_scalar_at(grid, h)
                    answers = f"{answers}{grid} {letter} {count}"
if answers != "":
    print(answers)`,
    go: `subsets := make([]string, 512)
buckets := make([]int, 512)
prefix := make([]int, 512)
center := make([]int, 512)
best := 0
result := ""
for i := 0; i < size; i++ {
    tiles := keys[i]
    n := ut_scalar_length(tiles)
    if n > 2 && n <= 9 {
        found := 0
        middle := 0
        for p := 0; p < 9; p++ {
            ch := ut_scalar_at("deegklnow", p)
            if found < n && ch == ut_scalar_at(tiles, found) {
                if ch == "k" {
                    middle = 1
                }
                found++
            }
        }
        if found == n && middle == 1 {
            fmt.Println(words[i])
        }
    }
    if n == 9 && ut_scalar_compare(ut_scalar_at(tiles, 0), "a") >= 0 && ut_scalar_compare(ut_scalar_at(tiles, 8), "z") <= 0 {
        first := heads[bucket(tiles, capacity)] - 1
        for first < i && keys[first] != tiles {
            first = links[first] - 1
        }
        if first == i {
            scores := make([]int, 9)
            last := 0
            limit := 1
            index := 8
            for j := 8; j >= 0; j-- {
                ch := ut_scalar_at(tiles, j)
                value := bucket(ch, capacity)
                from := 0
                if j < 8 && ch == ut_scalar_at(tiles, j + 1) {
                    from = last
                } else {
                    index = j
                }
                last = limit
                for a := from; a < last; a++ {
                    key := ch + subsets[a]
                    slot := (buckets[a] * 29 + value) % capacity
                    subsets[limit] = key
                    buckets[limit] = slot
                    center[limit] = index
                    prefix[limit] = a
                    if index != j {
                        prefix[limit] = prefix[a]
                    }
                    if ut_scalar_length(key) >= 3 {
                        node := heads[slot]
                        hits := 0
                        for node > 0 {
                            if keys[node - 1] == key {
                                hits++
                            }
                            node = links[node - 1]
                        }
                        if hits > 0 {
                            pos := limit
                            for pos != 0 {
                                label := center[pos]
                                scores[label] += hits
                                pos = prefix[pos]
                            }
                        }
                    }
                    limit++
                }
            }
            for k := 0; k < 9; k++ {
                total := scores[k]
                if total > best {
                    best = total
                    result = ""
                }
                if total == best {
                    if result != "" {
                        result += "\\n"
                    }
                    letter := ut_scalar_at(tiles, k)
                    result = fmt.Sprintf("%v%v %v %v", result, tiles, letter, total)
                }
            }
        }
    }
}
if result != "" {
    fmt.Println(result)
}`,
    rust: `let mut parts = vec![String::new(); 512];
let mut slots = vec![0; 512];
let mut parent = vec![0; 512];
let mut tile = vec![0; 512];
let mut best = 0;
let mut output = String::new();
for i in 0..size {
    let grid = keys[i as usize].clone();
    let n = ut_scalar_length(&grid);
    if n >= 3 && n <= 9 {
        let mut a = 0;
        let mut b = 0;
        let mut found = 0;
        while a < n && b < 9 {
            let letter = ut_scalar_at(&grid, a);
            if letter == ut_scalar_at("deegklnow", b) {
                if letter == "k" {
                    found = 1;
                }
                a += 1;
            }
            b += 1;
        }
        if found == 1 && a == n {
            println!("{}", words[i as usize]);
        }
    }
    if n == 9 && ut_scalar_compare(&ut_scalar_at(&grid, 0), "a") >= 0 && ut_scalar_compare(&ut_scalar_at(&grid, 8), "z") <= 0 {
        let mut first = heads[bucket(&grid, capacity) as usize];
        while first > 0 && keys[(first - 1) as usize] != grid {
            first = links[(first - 1) as usize];
        }
        if first == i + 1 {
            let mut counts = vec![0; 9];
            let mut length = 1;
            let mut prior = 0;
            let mut position = 0;
            for k in 0..9 {
                let letter = ut_scalar_at(&grid, k);
                let value = bucket(&letter, capacity);
                let mut start = 0;
                if k > 0 && ut_scalar_at(&grid, k - 1) == letter {
                    start = prior;
                } else {
                    position = k;
                }
                prior = length;
                let mut p = start;
                while p < prior {
                    let part = format!("{}{}", parts[p as usize], letter);
                    let slot = (slots[p as usize] * 37 + value) % capacity;
                    parts[length as usize] = part.clone();
                    slots[length as usize] = slot;
                    tile[length as usize] = position;
                    if start == 0 {
                        parent[length as usize] = p;
                    } else {
                        parent[length as usize] = parent[p as usize];
                    }
                    if ut_scalar_length(&part) >= 3 {
                        let mut cursor = heads[slot as usize];
                        while cursor > 0 {
                            if keys[(cursor - 1) as usize] == part {
                                let mut at = length;
                                while at > 0 {
                                    let target = tile[at as usize];
                                    counts[target as usize] += 1;
                                    at = parent[at as usize];
                                }
                            }
                            cursor = links[(cursor - 1) as usize];
                        }
                    }
                    length += 1;
                    p += 1;
                }
            }
            for j in 0..9 {
                let count = counts[j as usize];
                if count >= best {
                    if count > best {
                        best = count;
                        output = String::new();
                    } else if output != "" {
                        output = format!("{}\\n", output);
                    }
                    let ch = ut_scalar_at(&grid, j);
                    output = format!("{}{} {} {}", output, grid, ch, count);
                }
            }
        }
    }
}
if output != "" {
    println!("{}", output);
}`,
  }),
};
