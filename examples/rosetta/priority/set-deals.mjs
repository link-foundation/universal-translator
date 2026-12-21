// A deck index is a base-three number with one trit per feature. Test the
// numerical rule against direct counts of distinct words for each feature.
const labels = Array.from({ length: 81 }, (_, i) =>
  [
    ['one', 'two', 'three'][i % 3],
    ['red', 'green', 'purple'][Math.floor(i / 3) % 3],
    ['solid', 'striped', 'open'][Math.floor(i / 9) % 3],
    ['oval', 'squiggle', 'diamond'][Math.floor(i / 27)],
  ].join(' ')
);
function deal([names, n, target, seed]) {
  const features = names.map((s) => s.split(' '));
  for (let round = 0; round < 1000; round++) {
    const deck = Array.from(names, (_, i) => i);
    for (let i = 80; i > 0; i--) {
      seed = (seed * 48271) % 2147483647;
      const j = seed % (i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const selected = deck.slice(0, n);
    const sets = [];
    for (const [a, i] of selected.entries()) {
      for (const [b, j] of selected.entries()) {
        if (a >= b) {
          continue;
        }
        for (const [c, k] of selected.entries()) {
          if (
            b < c &&
            features[i].every(
              (v, h) => new Set([v, features[j][h], features[k][h]]).size !== 2
            )
          ) {
            sets.push([a + 1, b + 1, c + 1].join(' '));
          }
        }
      }
    }
    if (!target || sets.length === target) {
      return [...selected.map((i) => names[i]), 'Sets', ...sets].join('\n');
    }
  }
  throw new Error('No matching deal');
}
const sources = {
  name: 'play',
  textLists: [0],
  javascript: `function play(labels, n, target, seed) {
  const deck = new Array(81).fill(0);
  let count = -1;
  let sets = "";
  while (count < 0 || (target > 0 && count !== target)) {
    for (let d = 0; d < 81; d++) deck[d] = d;
    let size = 81;
    while (size > 1) {
      seed = seed * 48271 % 2147483647;
      const pick = seed % size;
      size--;
      const saved = deck[pick];
      deck[pick] = deck[size];
      deck[size] = saved;
    }
    count = 0;
    sets = "";
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        for (let c = b + 1; c < n; c++) {
          let valid = 1;
          let scale = 1;
          while (scale <= 27) {
            const sum = Math.floor(deck[a] / scale) + Math.floor(deck[b] / scale) + Math.floor(deck[c] / scale);
            if (sum % 3 !== 0) valid = 0;
            scale *= 3;
          }
          if (valid === 1) {
            count++;
            const x = a + 1;
            const y = b + 1;
            const z = c + 1;
            sets = \`\${sets}\\n\${x} \${y} \${z}\`;
          }
        }
      }
    }
  }
  let out = "";
  for (let i = 0; i < n; i++) {
    out += labels[deck[i]];
    out += "\\n";
  }
  out += "Sets";
  out += sets;
  return out;
}`,
  python: `def play(labels, n, target, seed):
    deck = [0] * 81
    count = -1
    sets = ""
    while count < 0 or (target > 0 and count != target):
        for d in range(81):
            deck[d] = d
        size = 81
        while size > 1:
            seed = seed * 48271 % 2147483647
            pick = seed % size
            size -= 1
            saved = deck[pick]
            deck[pick] = deck[size]
            deck[size] = saved
        count = 0
        sets = ""
        for a in range(n):
            for b in range(a + 1, n):
                for c in range(b + 1, n):
                    valid = 1
                    scale = 1
                    while scale <= 27:
                        total = deck[a] // scale + deck[b] // scale + deck[c] // scale
                        if total % 3 != 0:
                            valid = 0
                        scale *= 3
                    if valid == 1:
                        count += 1
                        x = a + 1
                        y = b + 1
                        z = c + 1
                        sets = f"{sets}\\n{x} {y} {z}"
    out = ""
    for i in range(n):
        out += labels[deck[i]]
        out += "\\n"
    out += "Sets"
    out += sets
    return out`,
  go: `func play(labels []string, n int, target int, seed int) string {
  deck := make([]int, 81)
  count := -1
  sets := ""
  for count < 0 || (target > 0 && count != target) {
    for d := 0; d < 81; d++ { deck[d] = d }
    size := 81
    for size > 1 {
      seed = seed * 48271 % 2147483647
      pick := seed % size
      size--
      saved := deck[pick]
      deck[pick] = deck[size]
      deck[size] = saved
    }
    count = 0
    sets = ""
    for a := 0; a < n; a++ {
      for b := a + 1; b < n; b++ {
        for c := b + 1; c < n; c++ {
          valid := 1
          scale := 1
          for scale <= 27 {
            sum := deck[a] / scale + deck[b] / scale + deck[c] / scale
            if sum % 3 != 0 { valid = 0 }
            scale *= 3
          }
          if valid == 1 {
            count++
            x := a + 1
            y := b + 1
            z := c + 1
            sets = fmt.Sprintf("%v\\n%v %v %v", sets, x, y, z)
          }
        }
      }
    }
  }
  out := ""
  for i := 0; i < n; i++ {
    out += labels[deck[i]]
    out += "\\n"
  }
  out += "Sets"
  out += sets
  return out
}`,
  rust: `fn play(labels: Vec<String>, n: i64, target: i64, mut seed: i64) -> String {
  let mut deck = vec![0; 81];
  let mut count = -1;
  let mut sets = String::new();
  while count < 0 || (target > 0 && count != target) {
    for d in 0..81 { deck[d as usize] = d; }
    let mut size = 81;
    while size > 1 {
      seed = seed * 48271 % 2147483647;
      let pick = seed % size;
      size -= 1;
      let saved = deck[pick as usize];
      deck[pick as usize] = deck[size as usize];
      deck[size as usize] = saved;
    }
    count = 0;
    sets = String::new();
    for a in 0..n {
      for b in a + 1..n {
        for c in b + 1..n {
          let mut valid = 1;
          let mut scale = 1;
          while scale <= 27 {
            let sum = deck[a as usize] / scale + deck[b as usize] / scale + deck[c as usize] / scale;
            if sum % 3 != 0 { valid = 0; }
            scale *= 3;
          }
          if valid == 1 {
            count += 1;
            let x = a + 1;
            let y = b + 1;
            let z = c + 1;
            sets = format!("{}\\n{} {} {}", sets, x, y, z);
          }
        }
      }
    }
  }
  let mut out = String::new();
  for i in 0..n {
    out.push_str(&labels[deck[i as usize] as usize]);
    out.push_str("\\n");
  }
  out.push_str("Sets");
  out.push_str(&sets);
  out
}`,
};
const hands = [
  [labels, 12, 0, 350],
  [labels, 3, 0, 38],
  [labels, 15, 0, 761],
];
const modes = [
  [labels, 9, 4, 42],
  [labels, 12, 6, 157],
];
const cards = {
  pageid: 19517,
  revision: 420982,
  inputs: hands,
  expected: hands.map(deal),
  ...sources,
};
const puzzle = {
  pageid: 9242,
  revision: 420980,
  inputs: modes,
  expected: modes.map(deal),
  ...sources,
};
export const setDeals = [cards, puzzle];
