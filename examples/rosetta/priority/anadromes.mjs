import { buckets } from './word-anagrams.mjs';

// The words.txt file is unsorted. Index words as they arrive, resolving
// collisions by exact spelling. Report each pair when its second word appears.
export const anadromes = {
  pageid: 14308,
  revision: 420327,
  count: 17,
  file: 'words.txt',
  unsorted: true,
  words: [
    'stressed',
    'abcdeF',
    'desserts',
    'deliver',
    'desserts',
    'racecar',
    'abcdef',
    'fedcba',
    'reviled',
    'Desserts',
    'stressed',
  ],
  more: [
    'abc-def',
    'DEF-CBA',
    'fed-cba',
    'leveler',
    'relevel',
    'a😀bcdef',
    'fedcb😀a',
    'relevel',
    'leveler',
  ],
  matches(entries) {
    const seen = new Set();
    const pairs = [];
    for (const word of new Set(entries)) {
      const letters = [...word];
      if (letters.length > 6) {
        const reversed = letters.reverse().join('');
        if (seen.has(reversed)) {
          pairs.push(`${reversed} ${word}`);
        }
        seen.add(word);
      }
    }
    return pairs;
  },
  helpers: buckets,
  javascript: `const capacity = size * 2 + 1;
const first = new Array(capacity).fill(0);
const next = new Array(size).fill(0);
for (let i = 0; i < size; i++) {
  const word = words[i];
  const n = ut_scalar_length(word);
  if (n > 6) {
    const bin = bucket(word, capacity);
    let known = first[bin];
    while (known > 0 && words[known - 1] !== word) known = next[known - 1];
    if (known === 0) {
      let other = "";
      for (let j = n - 1; j >= 0; j--) other += ut_scalar_at(word, j);
      let at = first[bucket(other, capacity)];
      while (at > 0 && words[at - 1] !== other) at = next[at - 1];
      if (at > 0) console.log(\`\${other} \${word}\`);
      next[i] = first[bin];
      first[bin] = i + 1;
    }
  }
}`,
  python: `capacity = size + size + 1
heads = [0] * capacity
links = [0] * size
for row in range(size):
    word = words[row]
    n = ut_scalar_length(word)
    if n >= 7:
        key = bucket(word, capacity)
        entry = heads[key] - 1
        while entry >= 0 and words[entry] != word:
            entry = links[entry] - 1
        if entry < 0:
            reverse = ""
            for i in range(n):
                reverse = ut_scalar_at(word, i) + reverse
            j = heads[bucket(reverse, capacity)] - 1
            while j >= 0:
                if words[j] == reverse:
                    print(f"{reverse} {word}")
                j = links[j] - 1
            links[row] = heads[key]
            heads[key] = row + 1`,
  go: `capacity := 2 * size + 1
heads := make([]int, capacity)
older := make([]int, size)
for i := 0; i < size; i++ {
    word := words[i]
    n := ut_scalar_length(word)
    if n > 6 {
        slot := bucket(word, capacity)
        same := heads[slot]
        for same != 0 && words[same - 1] != word {
            same = older[same - 1]
        }
        if same == 0 {
            backward := ""
            for j := 1; j <= n; j++ {
                backward += ut_scalar_at(word, n - j)
            }
            pos := heads[bucket(backward, capacity)]
            for pos > 0 {
                if words[pos - 1] == backward {
                    fmt.Printf("%s %s\\n", backward, word)
                }
                pos = older[pos - 1]
            }
            older[i] = heads[slot]
            heads[slot] = i + 1
        }
    }
}`,
  rust: `let capacity = size * 2 + 1;
let mut bins = vec![0; capacity as usize];
let mut prev = vec![0; size as usize];
for i in 0..size {
    let word = words[i as usize].clone();
    let mut left = ut_scalar_length(&word);
    if left >= 7 {
        let home = bucket(&word, capacity);
        let mut current = bins[home as usize] - 1;
        while current >= 0 && words[current as usize] != word {
            current = prev[current as usize] - 1;
        }
        if current < 0 {
            let mut other = String::new();
            while left > 0 {
                left -= 1;
                other.push_str(&ut_scalar_at(&word, left));
            }
            let index = bucket(&other, capacity);
            let mut match_at = bins[index as usize];
            while match_at != 0 && words[(match_at - 1) as usize] != other {
                match_at = prev[(match_at - 1) as usize];
            }
            if match_at != 0 {
                println!("{} {}", other, word);
            }
            prev[i as usize] = bins[home as usize];
            bins[home as usize] = i + 1;
        }
    }
}`,
};
