// The optimal strategy succeeds iff no permutation cycle exceeds n/2.
// Check this invariant separately from the programs' individual searches.
const cases = [
  [100, 3000, 79],
  [10, 3000, 321],
  [2, 3000, 54],
];
function frequencies([n, total, seed]) {
  let state = 275;
  let random = 0,
    optimal = 0;
  for (let trial = 0; trial < total; trial++) {
    const deck = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      seed = (seed * 48271) % 2147483647;
      const j = seed % (i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const seen = new Set();
    let longest = 0;
    for (let i = 0; i < n; i++) {
      const before = seen.size;
      for (let j = i; !seen.has(j); j = deck[j]) {
        seen.add(j);
      }
      longest = Math.max(longest, seen.size - before);
    }
    if (longest <= n / 2) {
      optimal++;
    }
    if (
      deck.every((_, i) => {
        const remaining = deck.slice();
        for (let k = 0; k < n / 2; k++) {
          state = (state * 48271) % 2147483647;
          const pick = state % remaining.length;
          if (remaining[pick] === i) {
            return true;
          }
          const last = remaining.pop();
          if (pick < remaining.length) {
            remaining[pick] = last;
          }
        }
        return false;
      })
    ) {
      random++;
    }
  }
  return [random, optimal].map((x) => `${x}/${total}`).join(' ');
}
const trials = {
  pageid: 12623,
  revision: 420161,
  name: 'drawers',
  inputs: cases,
  expected: cases.map(frequencies),
  javascript: `function drawers(n, trials, seed) {
  const boxes = new Array(n).fill(0);
  const unused = new Array(n).fill(0);
  let state = 275;
  let random = 0;
  let optimal = 0;
  for (let t = 0; t < trials; t++) {
    for (let i = 0; i < n; i++) boxes[i] = i;
    let size = n;
    while (size > 1) {
      seed = seed * 48271 % 2147483647;
      const j = seed % size;
      size--;
      const temp = boxes[j];
      boxes[j] = boxes[size];
      boxes[size] = temp;
    }
    for (let mode = 0; mode < 2; mode++) {
      let person = 0;
      let won = 1;
      while (person < n && won === 1) {
        if (mode === 0) {
          for (let k = 0; k < n; k++) unused[k] = k;
        }
        let pick = person;
        let tries = 0;
        won = 0;
        while (tries * 2 < n && won === 0) {
          if (mode === 0) {
            state = state * 48271 % 2147483647;
            const slot = state % (n - tries);
            pick = unused[slot];
            unused[slot] = unused[n - tries - 1];
          }
          pick = boxes[pick];
          if (pick === person) won = 1;
          tries++;
        }
        person++;
      }
      if (mode === 0) random += won;
      else optimal += won;
    }
  }
  return \`\${random}/\${trials} \${optimal}/\${trials}\`;
}`,
  python: `def drawers(n, trials, seed):
    boxes = [0] * n
    unused = [0] * n
    state = 275
    random = 0
    optimal = 0
    for t in range(trials):
        for i in range(n):
            boxes[i] = i
        size = n
        while size > 1:
            seed = seed * 48271 % 2147483647
            j = seed % size
            size -= 1
            temp = boxes[j]
            boxes[j] = boxes[size]
            boxes[size] = temp
        for mode in range(2):
            person = 0
            won = 1
            while person < n and won == 1:
                if mode == 0:
                    for k in range(n):
                        unused[k] = k
                pick = person
                tries = 0
                won = 0
                while tries * 2 < n and won == 0:
                    if mode == 0:
                        state = state * 48271 % 2147483647
                        slot = state % (n - tries)
                        pick = unused[slot]
                        unused[slot] = unused[n - tries - 1]
                    pick = boxes[pick]
                    if pick == person:
                        won = 1
                    tries += 1
                person += 1
            if mode == 0:
                random += won
            else:
                optimal += won
    return f"{random}/{trials} {optimal}/{trials}"`,
  go: `func drawers(n int, trials int, seed int) string {
  boxes := make([]int, n)
  unused := make([]int, n)
  state := 275
  random := 0
  optimal := 0
  for t := 0; t < trials; t++ {
    for i := 0; i < n; i++ { boxes[i] = i }
    size := n
    for size > 1 {
      seed = seed * 48271 % 2147483647
      j := seed % size
      size--
      temp := boxes[j]
      boxes[j] = boxes[size]
      boxes[size] = temp
    }
    for mode := 0; mode < 2; mode++ {
      person := 0
      won := 1
      for person < n && won == 1 {
        if mode == 0 {
          for k := 0; k < n; k++ { unused[k] = k }
        }
        pick := person
        tries := 0
        won = 0
        for tries * 2 < n && won == 0 {
          if mode == 0 {
            state = state * 48271 % 2147483647
            slot := state % (n - tries)
            pick = unused[slot]
            unused[slot] = unused[n - tries - 1]
          }
          pick = boxes[pick]
          if pick == person { won = 1 }
          tries++
        }
        person++
      }
      if mode == 0 { random += won } else { optimal += won }
    }
  }
  return fmt.Sprintf("%v/%v %v/%v", random, trials, optimal, trials)
}`,
  rust: `fn drawers(n: i64, trials: i64, mut seed: i64) -> String {
  let mut boxes = vec![0; n as usize];
  let mut unused = vec![0; n as usize];
  let mut state = 275;
  let mut random = 0;
  let mut optimal = 0;
  for _t in 0..trials {
    for i in 0..n { boxes[i as usize] = i; }
    let mut size = n;
    while size > 1 {
      seed = seed * 48271 % 2147483647;
      let j = seed % size;
      size -= 1;
      let temp = boxes[j as usize];
      boxes[j as usize] = boxes[size as usize];
      boxes[size as usize] = temp;
    }
    for mode in 0..2 {
      let mut person = 0;
      let mut won = 1;
      while person < n && won == 1 {
        if mode == 0 {
          for k in 0..n { unused[k as usize] = k; }
        }
        let mut pick = person;
        let mut tries = 0;
        won = 0;
        while tries * 2 < n && won == 0 {
          if mode == 0 {
            state = state * 48271 % 2147483647;
            let slot = state % (n - tries);
            pick = unused[slot as usize];
            unused[slot as usize] = unused[(n - tries - 1) as usize];
          }
          pick = boxes[pick as usize];
          if pick == person { won = 1; }
          tries += 1;
        }
        person += 1;
      }
      if mode == 0 { random += won; } else { optimal += won; }
    }
  }
  format!("{}/{} {}/{}", random, trials, optimal, trials)
}`,
};
export const drawerTrials = [trials];
