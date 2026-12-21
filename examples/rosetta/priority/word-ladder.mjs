import { indent, lookup } from './dictionary-search.mjs';

const requests = [
  ['boy', 'man'],
  ['girl', 'lady'],
  ['john', 'jane'],
  ['child', 'adult'],
];

// Reference graph. Each wildcard indexes the set of words which differ
// only at that position. The four submitted searches instead construct
// individual neighbours and use binary search in the sorted word file.
function shortest(words, from, to) {
  const edges = new Map();
  const pattern = (word, i) => `${word.slice(0, i)}*${word.slice(i + 1)}`;
  for (const word of words) {
    if (word.length === from.length && /^[a-z]+$/u.test(word)) {
      for (let i = 0; i < word.length; i++) {
        const key = pattern(word, i);
        if (!edges.has(key)) {
          edges.set(key, []);
        }
        edges.get(key).push(word);
      }
    }
  }
  const queue = words.includes(from) ? [[from]] : [];
  const seen = new Set([from]);
  for (const path of queue) {
    const current = path.at(-1);
    if (current === to) {
      return path.join(' -> ');
    }
    for (let i = 0; i < current.length; i++) {
      for (const next of edges.get(pattern(current, i)) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push([...path, next]);
        }
      }
    }
  }
  return `${from} -> ${to}: impossible`;
}

const visit = lookup('candidate', {
  javascript: `if (previous[candidateLow] === 0) {
  previous[candidateLow] = current + 1;
  queue[tail] = candidateLow;
  tail++;
}`,
  python: `if parent[candidate_mid] == 0:
    parent[candidate_mid] = current + 1
    queue[tail] = candidate_mid
    tail += 1`,
  go: `if pred[candidatePos] == 0 {
    queue[end] = candidatePos
    end++
    pred[candidatePos] = row + 1
}`,
  rust: `let neighbor = candidate_lo - 1;
if previous[neighbor as usize] == 0 {
    previous[neighbor as usize] = current + 1;
    queue[tail as usize] = neighbor;
    tail += 1;
}`,
});

export const ladder = {
  pageid: 13666,
  revision: 417797,
  count: 4,
  files: {
    'starts.txt': requests.map(([word]) => word).join('\n'),
    'goals.txt': requests.map(([, word]) => word).join('\n'),
  },
  words: [
    'boy',
    'bay',
    'ban',
    'man',
    'may',
    'girl',
    'gill',
    'gall',
    'gale',
    'gaze',
    'laze',
    'lazy',
    'lady',
    'john',
    'cohn',
    'conn',
    'cone',
    'cane',
    'jane',
    'child',
    'adult',
  ],
  more: [
    'boy',
    'box',
    'ban',
    'man',
    'girl',
    'gill',
    'gall',
    'john',
    'jahn',
    'jann',
    'jane',
    'adult',
  ],
  matches: (entries) =>
    requests.map(([from, to]) => shortest(entries, from, to)),
  javascript: `const starts = readFileLines("starts.txt");
const goals = readFileLines("goals.txt");
for (let q = 0; q < starts.length; q++) {
  const start = starts[q];
  const goal = goals[q];
  const previous = new Array(size).fill(0);
  const queue = new Array(size).fill(0);
  let head = 0;
  let tail = 0;
  for (let row = 0; row < size; row++) {
    if (words[row] === start) {
      previous[row] = row + 1;
      queue[0] = row;
      tail = 1;
    }
  }
  let answer = start + " -> " + goal + ": impossible";
  while (head < tail) {
    const current = queue[head];
    head++;
    const word = words[current];
    if (word === goal) {
      answer = goal;
      let index = current;
      while (previous[index] !== index + 1) {
        index = previous[index] - 1;
        answer = words[index] + " -> " + answer;
      }
      head = tail;
    } else {
      const n = ut_scalar_length(word);
      for (let pos = 0; pos < n; pos++) {
        const prefix = ut_scalar_slice(word, 0, pos);
        const suffix = ut_scalar_slice(word, pos + 1, n);
        for (let k = 0; k < 26; k++) {
          const candidate = prefix + ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k) + suffix;
${indent(visit.javascript, 10)}
        }
      }
    }
  }
  console.log(answer);
}`,
  python: `starts = read_file_lines("starts.txt")
goals = read_file_lines("goals.txt")
for query in range(len(starts)):
    source = starts[query]
    target = goals[query]
    parent = [0] * size
    queue = [0] * size
    head = 0
    tail = 0
    finish = -1
    for i in range(size):
        if words[i] == source:
            parent[i] = i + 1
            queue[0] = i
            tail = 1
        if words[i] == target:
            finish = i
    while head < tail and finish >= 0 and parent[finish] == 0:
        current = queue[head]
        word = words[current]
        head += 1
        width = ut_scalar_length(word)
        for pos in range(width):
            front = ut_scalar_slice(word, 0, pos)
            back = ut_scalar_slice(word, pos + 1, width)
            for letter in range(26):
                candidate = front + ut_scalar_at("abcdefghijklmnopqrstuvwxyz", letter) + back
${indent(visit.python, 16)}
    if finish < 0 or parent[finish] == 0:
        print(source + " -> " + target + ": impossible")
    else:
        path = target
        index = finish
        while words[index] != source:
            index = parent[index] - 1
            path = words[index] + " -> " + path
        print(path)`,
  go: `starts := utReadFileLines("starts.txt")
goals := utReadFileLines("goals.txt")
for q := 0; q < len(starts); q++ {
    pred := make([]int, size)
    queue := make([]int, size)
    end := 0
    for i := 0; i < size; i++ {
        if words[i] == starts[q] {
            queue[0] = i
            pred[i] = i + 1
            end = 1
        }
    }
    path := ""
    at := 0
    for at < end && path == "" {
        row := queue[at]
        at++
        word := words[row]
        if word == goals[q] {
            path = word
            cursor := row
            for pred[cursor] != cursor + 1 {
                cursor = pred[cursor] - 1
                path = words[cursor] + " -> " + path
            }
        } else {
            n := ut_scalar_length(word)
            for j := 0; j < n; j++ {
                left := ut_scalar_slice(word, 0, j)
                right := ut_scalar_slice(word, j + 1, n)
                for k := 0; k < 26; k++ {
                    candidate := left + ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k) + right
${indent(visit.go, 20)}
                }
            }
        }
    }
    if path == "" {
        path = starts[q] + " -> " + goals[q] + ": impossible"
    }
    fmt.Println(path)
}`,
  rust: `let starts = read_file_lines("starts.txt");
let goals = read_file_lines("goals.txt");
for q in 0..starts.len() as i64 {
    let source = starts[q as usize].clone();
    let target = goals[q as usize].clone();
    let mut previous = vec![0; size as usize];
    let mut queue = vec![0; size as usize];
    let mut head = 0;
    let mut tail = 0;
    let mut finish = -1;
    for i in 0..size {
        if words[i as usize] == source {
            previous[i as usize] = i + 1;
            queue[0] = i;
            tail = 1;
        }
        if words[i as usize] == target {
            finish = i;
        }
    }
    let width = ut_scalar_length(&source);
    while head < tail && finish >= 0 && previous[finish as usize] == 0 {
        let current = queue[head as usize];
        head += 1;
        let word = words[current as usize].clone();
        for p in 0..width {
            let prefix = ut_scalar_slice(&word, 0, p);
            let suffix = ut_scalar_slice(&word, p + 1, width);
            for k in 0..26 {
                let candidate = format!("{}{}{}", prefix, ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k), suffix);
${indent(visit.rust, 16)}
            }
        }
    }
    let mut result = format!("{} -> {}: impossible", source, target);
    if finish >= 0 && previous[finish as usize] > 0 {
        result = target;
        let mut i = finish;
        while words[i as usize] != source {
            i = previous[i as usize] - 1;
            result = format!("{} -> {}", words[i as usize], result);
        }
    }
    println!("{}", result);
}`,
};
