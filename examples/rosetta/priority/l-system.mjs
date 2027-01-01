// Parallel rewriting followed by execution on a one-register machine.
// The fixture driver packs each symbol as its position in the alphabet.
// For symbol i, the half-open slice [offsets[i], offsets[i+1]) contains
// its replacement. This works with both erasing and identity rules.
export const systems = [
  ['I', { I: 'M', M: 'MI' }, 5, { I: '*', M: '+' }],
  ['AB', { A: 'BA', B: 'A' }, 2, { A: '+', B: '*' }],
  ['X-X', { X: 'XX' }, 2, { X: '+', '-': '*' }],
  ['AO', { A: '', O: 'AO' }, 2, { A: '+', O: '*' }],
  ['ΩZ', { Ω: 'Z', Z: 'Ω' }, 0, { Z: '*', Ω: '+' }],
  ['Ω', { Ω: 'ΩΩ' }, 3, { Ω: '-' }],
  ['A', { A: '', B: 'B' }, 1, { A: '+', B: '-' }],
];

function encode([axiom, rules, steps, operations]) {
  const alphabet = Object.keys(operations);
  const symbols = (word) => Array.from(word, (c) => alphabet.indexOf(c));
  const offsets = [0];
  const replacements = [];
  let width = 1;
  for (const symbol of alphabet) {
    const rule = symbols(rules[symbol] ?? symbol);
    replacements.push(...rule);
    offsets.push(replacements.length);
    width = Math.max(width, rule.length);
  }
  const codes = { '+': 1, '-': -1, '*': 2 };
  const actions = Object.values(operations).map((op) => codes[op]);
  const seed = symbols(axiom);
  // Upper bound on workspace, independent of the generated word.
  return [
    seed,
    offsets,
    replacements,
    steps,
    actions,
    seed.length * width ** steps,
  ];
}

export const lsystem = {
  pageid: 20396,
  revision: 419685,
  name: 'lsystem',
  inputs: systems.map(encode),
  expected: [19, 7, 12, 2, 2, -8, 0],
  javascript: `function lsystem(seed, offsets, replacements, steps, actions, capacity) {
  const word = new Array(capacity).fill(0);
  const pending = new Array(capacity).fill(0);
  let size = seed.length;
  for (let i = 0; i < size; i++) {
    word[i] = seed[i];
  }
  for (let step = 0; step < steps; step++) {
    let used = 0;
    for (let pos = 0; pos < size; pos++) {
      const letter = word[pos];
      const first = offsets[letter];
      const last = offsets[letter + 1];
      for (let slot = first; slot < last; slot++) {
        pending[used] = replacements[slot];
        used++;
      }
    }
    size = used;
    for (let copy = 0; copy < size; copy++) {
      word[copy] = pending[copy];
    }
  }
  let total = 0;
  for (let index = 0; index < size; index++) {
    const code = actions[word[index]];
    if (code === 2) {
      total *= 2;
    } else {
      total += code;
    }
  }
  return total;
}`,
  python: `def lsystem(axiom, starts, rules, count, commands, limit):
    text = [0] * limit
    buffer = [0] * limit
    length = len(axiom)
    for i in range(length):
        text[length - 1 - i] = axiom[i]
    for iteration in range(count):
        end = 0
        for pos in range(length):
            key = text[pos]
            cursor = starts[key + 1]
            while cursor > starts[key]:
                cursor -= 1
                buffer[end] = rules[cursor]
                end += 1
        for j in range(end):
            text[j] = buffer[j]
        length = end
    result = 0
    while length > 0:
        length -= 1
        symbol = text[length]
        command = commands[symbol]
        if command == 2:
            result += result
        else:
            result += command
    return result`,
  go: `func lsystem(seed []int, offsets []int, rules []int, depth int, operations []int, capacity int) int {
    current := make([]int, capacity)
    previous := make([]int, capacity)
    size := len(seed)
    for i := 0; i < size; i++ {
        current[i] = seed[i]
    }
    for level := 0; level < depth; level++ {
        for j := 0; j < size; j++ {
            previous[j] = current[j]
        }
        width := size
        size = 0
        for k := 0; k < width; k++ {
            letter := previous[k]
            first := offsets[letter]
            last := offsets[letter + 1]
            for index := first; index < last; index++ {
                current[size] = rules[index]
                size++
            }
        }
    }
    value := 0
    for pos := 0; pos < size; pos++ {
        action := operations[current[pos]]
        if action == 2 {
            value *= 2
        } else {
            value += action
        }
    }
    return value
}`,
  rust: `fn lsystem(axiom: Vec<i64>, starts: Vec<i64>, rules: Vec<i64>, steps: i64, codes: Vec<i64>, limit: i64) -> i64 {
    let mut word = vec![0; limit as usize];
    let mut expanded = vec![0; limit as usize];
    let mut length = axiom.len() as i64;
    for i in 0..length {
        word[i as usize] = axiom[i as usize];
    }
    for _step in 0..steps {
        let mut next = 0;
        for pos in 0..length {
            let token = word[pos as usize];
            let left = starts[token as usize];
            let span = starts[(token + 1) as usize] - left;
            for offset in 0..span {
                expanded[(next + offset) as usize] = rules[(left + offset) as usize];
            }
            next += span;
        }
        length = next;
        for j in 0..length {
            word[j as usize] = expanded[j as usize];
        }
    }
    let mut result = 0;
    for p in 0..length {
        let symbol = word[p as usize];
        let action = codes[symbol as usize];
        if action == 2 {
            result *= 2;
        } else {
            result += action;
        }
    }
    return result;
}`,
};
