import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { functionFixture } from './functions.mjs';

// A trial has its own seed. The outer and inner generators use distinct
// multipliers so that adjacent trials do not just shift the same window.
// The check uses exact cross multiplication. Compare with the independent
// fractional oracle in experiments/issue-57-session/sampling-reference.mjs.
const reservoir = {
  pageid: 7760,
  revision: 420478,
  randomDraws: { bound: 2147483646, values: [0, 72, 41] },
  name: 'simulate',
  inputs: [
    [1, 9],
    [3, 50],
    [10, 1000000],
  ],
  expected: [
    '9',
    '20 14 16',
    '99725 100665 100232 100181 99982 99405 100078 99739 100097 99896',
  ],
  javascript: `function oneOfN(n, seed) {
  let selected = 1;
  for (let i = 2; i <= n; i++) {
    seed = seed * 48271 % 2147483647;
    if (i * seed < 2147483647) selected = i;
  }
  return selected;
}

function simulate(n, trials) {
  let start = Math.floor(Math.random() * 2147483646) + 1;
  const hits = new Array(n).fill(0);
  for (let i = 0; i < trials; i++) {
    start = start * 16807 % 2147483647;
    const line = oneOfN(n, start);
    hits[line - 1]++;
  }
  let out = "";
  for (let j = 0; j < n; j++) {
    if (j > 0) out += " ";
    out = \`\${out}\${hits[j]}\`;
  }
  return out;
}`,
  python: `def one_of_n(n, seed):
    selected = 1
    for i in range(2, n + 1):
        seed = seed * 48271 % 2147483647
        if i * seed < 2147483647:
            selected = i
    return selected

def simulate(n, trials):
    start = randrange(2147483646) + 1
    hits = [0] * n
    for i in range(trials):
        start = start * 16807 % 2147483647
        line = one_of_n(n, start)
        hits[line - 1] += 1
    out = ""
    for j in range(n):
        if j > 0:
            out += " "
        out = f"{out}{hits[j]}"
    return out`,
  go: `func oneOfN(n int, seed int) int {
  selected := 1
  for i := 2; i <= n; i++ {
    seed = seed * 48271 % 2147483647
    if i * seed < 2147483647 {
      selected = i
    }
  }
  return selected
}

func simulate(n int, trials int) string {
  start := ut_random_below(2147483646) + 1
  hits := make([]int, n)
  for i := 0; i < trials; i++ {
    start = start * 16807 % 2147483647
    line := oneOfN(n, start)
    hits[line - 1]++
  }
  out := ""
  for j := 0; j < n; j++ {
    if j > 0 {
      out += " "
    }
    out = fmt.Sprintf("%v%v", out, hits[j])
  }
  return out
}`,
  rust: `fn one_of_n(n: i64, mut seed: i64) -> i64 {
  let mut selected = 1;
  for i in 2..=n {
    seed = seed * 48271 % 2147483647;
    if i * seed < 2147483647 {
      selected = i;
    }
  }
  return selected;
}

fn simulate(n: i64, trials: i64) -> String {
  let mut start = ut_random_below(2147483646) + 1;
  let mut hits = vec![0; n as usize];
  for i in 0..trials {
    start = start * 16807 % 2147483647;
    let line = one_of_n(n, start);
    hits[(line - 1) as usize] += 1;
  }
  let mut out = String::new();
  for j in 0..n {
    if j > 0 {
      out += " ";
    }
    out = format!("{}{}", out, hits[j as usize]);
  }
  return out;
}`,
};

// Use one common range divisible by 3, 4, 5 and 6. The actual programs
// draw from the platform. Replay drivers check every consumed draw.
function coinReplay(size) {
  const values = [];
  let state = 73;
  const draw = () => {
    state = (state * 48271) % 2147483647;
    const value = state % 60;
    values.push(value);
    return value;
  };
  const expected = [];
  for (const n of [3, 4, 5, 6]) {
    const winners = new Set(Array.from({ length: 60 / n }, (_, i) => n * i));
    const biased = Array.from({ length: size }, () => draw()).filter((x) =>
      winners.has(x)
    ).length;
    const accepted = [];
    while (accepted.length < size && values.length <= 1000) {
      const first = winners.has(draw());
      const second = winners.has(draw());
      if (first !== second) {
        accepted.push(first);
      }
    }
    const fair = accepted.filter(Boolean).length;
    expected.push([n, size - biased, biased, size - fair, fair].join(' '));
  }
  if (values.length > 1000) {
    throw new RangeError('Too many draws for replay');
  }
  return { expected, randomDraws: { bound: 60, values } };
}

const trials = 24;
const coin = {
  pageid: 6715,
  revision: 420543,
  name: 'coins',
  inputs: [3, 4, 5, 6].map((n) => [n, trials]),
  ...coinReplay(trials),
  javascript: `function randN(n) {
  const draw = Math.floor(Math.random() * 60);
  if (draw % n === 0) return 1;
  return 0;
}

function unbiased(n) {
  let a = randN(n);
  let b = randN(n);
  while (a === b) {
    a = randN(n);
    b = randN(n);
  }
  return a;
}

function coins(n, trials) {
  let weighted = 0;
  let fair = 0;
  for (let i = 0; i < trials; i++) weighted += randN(n);
  for (let j = 0; j < trials; j++) fair += unbiased(n);
  return \`\${n} \${trials - weighted} \${weighted} \${trials - fair} \${fair}\`;
}`,
  python: `def rand_n(n):
    draw = randrange(60)
    if draw % n == 0:
        return 1
    return 0

def unbiased(n):
    a = rand_n(n)
    b = rand_n(n)
    while a == b:
        a = rand_n(n)
        b = rand_n(n)
    return a

def coins(n, trials):
    weighted = 0
    fair = 0
    for i in range(trials):
        weighted += rand_n(n)
    for j in range(trials):
        fair += unbiased(n)
    return f"{n} {trials - weighted} {weighted} {trials - fair} {fair}"`,
  go: `func randN(n int) int {
  draw := ut_random_below(60)
  if draw % n == 0 {
    return 1
  }
  return 0
}

func unbiased(n int) int {
  a := randN(n)
  b := randN(n)
  for a == b {
    a = randN(n)
    b = randN(n)
  }
  return a
}

func coins(n int, trials int) string {
  weighted := 0
  fair := 0
  for i := 0; i < trials; i++ {
    weighted += randN(n)
  }
  for j := 0; j < trials; j++ {
    fair += unbiased(n)
  }
  return fmt.Sprintf("%v %v %v %v %v", n, trials - weighted, weighted, trials - fair, fair)
}`,
  rust: `fn rand_n(n: i64) -> i64 {
  let draw = ut_random_below(60);
  if draw % n == 0 {
    return 1;
  }
  return 0;
}

fn unbiased(n: i64) -> i64 {
  let mut a = rand_n(n);
  let mut b = rand_n(n);
  while a == b {
    a = rand_n(n);
    b = rand_n(n);
  }
  return a;
}

fn coins(n: i64, trials: i64) -> String {
  let mut weighted = 0;
  let mut fair = 0;
  for i in 0..trials {
    weighted += rand_n(n);
  }
  for j in 0..trials {
    fair += unbiased(n);
  }
  return format!("{} {} {} {} {}", n, trials - weighted, weighted, trials - fair, fair);
}`,
};

export const samplingTasks = [reservoir, coin];

export function samplingFixture(task) {
  const helper = (language) =>
    [
      '// Universal Translator bounded random operation: ut_random_below',
      runtime[language].RandomBelow.replaceAll('@NAME@', 'ut_random_below'),
      '',
      task[language],
    ].join('\n');
  const fixture = functionFixture({
    ...task,
    python: `from random import randrange\n\n${task.python}`,
    rust: helper('rust'),
    go: `import "math/rand"\n\n${helper('go')}`,
  });
  fixture.runs[0].randomDraws = task.randomDraws;
  return fixture;
}
