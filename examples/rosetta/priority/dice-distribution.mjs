// Generator descriptor [sides, initial state]. Each step returns the new
// state and a one-based roll. Discard the one excess state in 1..2147483646
// before reducing modulo five. Only the five-sided die advances the PRNG.
const checker = {
  name: 'uniform',
  javascript: `function dice5(seed) {
  let next = seed * 48271 % 2147483647;
  while (next === 2147483646) next = next * 48271 % 2147483647;
  return [next, next % 5 + 1];
}

function dice7(seed) {
  let pair = 25;
  while (pair >= 21) {
    const left = dice5(seed);
    const right = dice5(left[0]);
    seed = right[0];
    pair = 5 * (left[1] - 1) + right[1] - 1;
  }
  return [seed, pair % 7 + 1];
}

function uniform(generator, trials, delta) {
  const sides = generator[0];
  let seed = generator[1];
  const bins = new Array(sides).fill(0);
  for (let i = 0; i < trials; i++) {
    if (sides === 7) {
      const seven = dice7(seed);
      seed = seven[0];
      bins[seven[1] - 1]++;
    } else {
      const five = dice5(seed);
      seed = five[0];
      bins[five[1] - 1]++;
    }
  }
  let high = 0;
  let low = trials;
  let out = "";
  for (let j = 0; j < sides; j++) {
    if (bins[j] > high) high = bins[j];
    if (bins[j] < low) low = bins[j];
    out = \`\${out}\${bins[j]} \`;
  }
  if (high - low > delta) return \`\${out}error\`;
  return \`\${out}ok\`;
}`,
  python: `def dice5(seed):
    next = seed * 48271 % 2147483647
    while next == 2147483646:
        next = next * 48271 % 2147483647
    return [next, next % 5 + 1]

def dice7(seed):
    pair = 25
    while pair >= 21:
        left = dice5(seed)
        right = dice5(left[0])
        seed = right[0]
        pair = 5 * (left[1] - 1) + right[1] - 1
    return [seed, pair % 7 + 1]

def uniform(generator, trials, delta):
    sides = generator[0]
    seed = generator[1]
    bins = [0] * sides
    for i in range(trials):
        if sides == 7:
            seven = dice7(seed)
            seed = seven[0]
            bins[seven[1] - 1] += 1
        else:
            five = dice5(seed)
            seed = five[0]
            bins[five[1] - 1] += 1
    high = 0
    low = trials
    out = ""
    for j in range(sides):
        if bins[j] > high:
            high = bins[j]
        if bins[j] < low:
            low = bins[j]
        out = f"{out}{bins[j]} "
    if high - low > delta:
        return f"{out}error"
    return f"{out}ok"`,
  go: `func dice5(seed int) []int {
  next := seed * 48271 % 2147483647
  for next == 2147483646 {
    next = next * 48271 % 2147483647
  }
  return []int{next, next % 5 + 1}
}

func dice7(seed int) []int {
  pair := 25
  for pair >= 21 {
    left := dice5(seed)
    right := dice5(left[0])
    seed = right[0]
    pair = 5 * (left[1] - 1) + right[1] - 1
  }
  return []int{seed, pair % 7 + 1}
}

func uniform(generator []int, trials int, delta int) string {
  sides := generator[0]
  seed := generator[1]
  bins := make([]int, sides)
  for i := 0; i < trials; i++ {
    if sides == 7 {
      seven := dice7(seed)
      seed = seven[0]
      bins[seven[1] - 1]++
    } else {
      five := dice5(seed)
      seed = five[0]
      bins[five[1] - 1]++
    }
  }
  high := 0
  low := trials
  out := ""
  for j := 0; j < sides; j++ {
    if bins[j] > high {
      high = bins[j]
    }
    if bins[j] < low {
      low = bins[j]
    }
    out = fmt.Sprintf("%v%v ", out, bins[j])
  }
  if high - low > delta {
    return fmt.Sprintf("%verror", out)
  }
  return fmt.Sprintf("%vok", out)
}`,
  rust: `fn dice5(seed: i64) -> Vec<i64> {
  let mut next = seed * 48271 % 2147483647;
  while next == 2147483646 {
    next = next * 48271 % 2147483647;
  }
  return vec![next, next % 5 + 1];
}

fn dice7(mut seed: i64) -> Vec<i64> {
  let mut pair = 25;
  while pair >= 21 {
    let left = dice5(seed);
    let right = dice5(left[0]);
    seed = right[0];
    pair = 5 * (left[1] - 1) + right[1] - 1;
  }
  return vec![seed, pair % 7 + 1];
}

fn uniform(generator: Vec<i64>, trials: i64, delta: i64) -> String {
  let sides = generator[0];
  let mut seed = generator[1];
  let mut bins = vec![0; sides as usize];
  for i in 0..trials {
    if sides == 7 {
      let seven = dice7(seed);
      seed = seven[0];
      bins[(seven[1] - 1) as usize] += 1;
    } else {
      let five = dice5(seed);
      seed = five[0];
      bins[(five[1] - 1) as usize] += 1;
    }
  }
  let mut high = 0;
  let mut low = trials;
  let mut out = String::new();
  for j in 0..sides {
    if bins[j as usize] > high {
      high = bins[j as usize];
    }
    if bins[j as usize] < low {
      low = bins[j as usize];
    }
    out = format!("{}{} ", out, bins[j as usize]);
  }
  if high - low > delta {
    return format!("{}error", out);
  }
  return format!("{}ok", out);
}`,
};

export const diceChecks = [
  {
    ...checker,
    pageid: 2501,
    revision: 419989,
    inputs: [[[7, 42], 1000000, 3000]],
    expected: ['143216 142994 142696 142358 143213 142658 142865 ok'],
  },
  {
    ...checker,
    pageid: 2502,
    revision: 416177,
    inputs: [
      [[7, 1], 10000, 160],
      [[7, 1], 10000, 0],
      [[5, 42], 10000, 200],
      // First step hits the discarded state. Without rejection both rolls are 2.
      [[5, 247665088], 2, 1],
    ],
    expected: [
      '1478 1382 1379 1457 1418 1479 1407 ok',
      '1478 1382 1379 1457 1418 1479 1407 error',
      '2037 1990 2001 2017 1955 ok',
      '0 1 0 1 0 ok',
    ],
  },
];
