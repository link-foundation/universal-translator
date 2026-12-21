// Exact common denominator from the published mapping. A table of
// repeated labels provides a reference independent of interval scanning.
const names = [
  'aleph',
  'beth',
  'gimel',
  'daleth',
  'he',
  'waw',
  'zayin',
  'heth',
];
const weights = [5, 6, 7, 8, 9, 10, 11].map((d) => 27720 / d).concat(1759);
function sample(seed) {
  const tickets = weights.flatMap((w, i) => Array(w).fill(i));
  if (tickets.length !== 27720) {
    throw new Error('Weights must sum to one');
  }
  const counts = weights.map(() => 0);
  let state = seed;
  for (let i = 0; i < 1000000; i++) {
    state = (state * 48271) % 2147483647;
    counts[tickets[Math.floor((state / 2147483647) * tickets.length)]]++;
  }
  return counts
    .map((c, i) => [names[i], `${weights[i]}/27720`, `${c}/1000000`].join(' '))
    .join('\n');
}
const choice = {
  pageid: 1456,
  revision: 420425,
  name: 'choice',
  textLists: [0],
  inputs: [[names, weights, 197]],
  expected: [sample(197)],
  javascript: `function choice(names, weights, seed) {
  const size = weights.length;
  const counts = new Array(size).fill(0);
  let state = seed;
  for (let trial = 0; trial < 1000000; trial++) {
    state = state * 48271 % 2147483647;
    let ticket = state * 27720;
    let index = 0;
    while (ticket >= weights[index] * 2147483647) {
      ticket -= weights[index] * 2147483647;
      index++;
    }
    counts[index]++;
  }
  let out = "";
  for (let i = 0; i < size; i++) {
    if (i > 0) {
      out += "\\n";
    }
    out += names[i];
    const weight = weights[i];
    const count = counts[i];
    out = \`\${out} \${weight}/27720 \${count}/1000000\`;
  }
  return out;
}`,
  python: `def choice(names, weights, seed):
    size = len(weights)
    counts = [0] * size
    state = seed
    for trial in range(1000000):
        state = state * 48271 % 2147483647
        ticket = state * 27720
        index = 0
        while ticket >= weights[index] * 2147483647:
            ticket -= weights[index] * 2147483647
            index += 1
        counts[index] += 1
    out = ""
    for i in range(size):
        if i > 0:
            out += "\\n"
        out += names[i]
        weight = weights[i]
        count = counts[i]
        out = f"{out} {weight}/27720 {count}/1000000"
    return out`,
  go: `func choice(names []string, weights []int, seed int) string {
  size := len(weights)
  counts := make([]int, size)
  state := seed
  for trial := 0; trial < 1000000; trial++ {
    state = state * 48271 % 2147483647
    ticket := state * 27720
    index := 0
    for ticket >= weights[index] * 2147483647 {
      ticket -= weights[index] * 2147483647
      index++
    }
    counts[index]++
  }
  out := ""
  for i := 0; i < size; i++ {
    if i > 0 {
      out += "\\n"
    }
    out += names[i]
    weight := weights[i]
    count := counts[i]
    out = fmt.Sprintf("%v %v/27720 %v/1000000", out, weight, count)
  }
  return out
}`,
  rust: `fn choice(names: Vec<String>, weights: Vec<i64>, seed: i64) -> String {
  let size = weights.len() as i64;
  let mut counts = vec![0; size as usize];
  let mut state = seed;
  for trial in 0..1000000 {
    state = state * 48271 % 2147483647;
    let mut ticket = state * 27720;
    let mut index = 0;
    while ticket >= weights[index as usize] * 2147483647 {
      ticket -= weights[index as usize] * 2147483647;
      index += 1;
    }
    counts[index as usize] += 1;
  }
  let mut out = String::new();
  for i in 0..size {
    if i > 0 {
      out.push_str("\\n");
    }
    out.push_str(&names[i as usize]);
    let weight = weights[i as usize];
    let count = counts[i as usize];
    out = format!("{} {}/27720 {}/1000000", out, weight, count);
  }
  return out;
}`,
};
export const weightedChoice = [choice];
