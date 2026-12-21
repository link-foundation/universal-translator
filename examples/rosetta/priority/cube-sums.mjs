// Group unordered pairs by sum. The cutoff on unseen cubes proves
// completeness through the final emitted value.
const inputs = [
  [1, 12],
  [5, 44],
  [25, 100],
];
function expected([limit, bound]) {
  const sums = new Map();
  for (let a = 1; a <= bound; a++) {
    for (let b = a; b <= bound; b++) {
      const sum = a ** 3 + b ** 3;
      if (!sums.has(sum)) {
        sums.set(sum, []);
      }
      sums.get(sum).push(`${a}^3 + ${b}^3`);
    }
  }
  const hits = [...sums]
    .filter(([, pairs]) => pairs.length > 1)
    .sort(([a], [b]) => a - b)
    .slice(0, limit);
  if (hits.length !== limit || hits.at(-1)[0] >= (bound + 1) ** 3) {
    throw new Error('Insufficient cube bound');
  }
  return hits.map(([sum, pairs]) => [sum, ...pairs].join(' = ')).join('\n');
}
// Merge rows of the triangular addition table, advancing every
// pointer whose sum matches the minimum in that pass.
const task = {
  pageid: 10006,
  revision: 416082,
  inputs,
  expected: inputs.map(expected),
  name: `taxicab`,
  javascript: `function taxicab(limit, bound) {
  let out = "";
  const cubes = new Array(bound + 1).fill(0);
  const nextIndex = new Array(bound + 1).fill(0);
  for (let i = 1; i < bound + 1; i++) {
    cubes[i] = i * i * i;
    nextIndex[i] = i;
  }
  let count = 0;
  while (count < limit) {
    let least = cubes[bound] * 2 + 1;
    let hits = 0;
    for (let i = 1; i < bound + 1; i++) {
      const j = nextIndex[i];
      if (j <= bound) {
        const sum = cubes[i] + cubes[j];
        if (sum < least) {
          least = sum;
          hits = 0;
        }
        if (sum === least) {
          hits += 1;
        }
      }
    }
    if (hits > 1) {
      if (count > 0) {
        out += "\\n";
      }
      out = \`\${out}\${least}\`;
      count += 1;
    }
    for (let i = 1; i < bound + 1; i++) {
      const j = nextIndex[i];
      if (j <= bound && cubes[i] + cubes[j] === least) {
        if (hits > 1) {
          out += " = ";
          out = \`\${out}\${i}\`;
          out += "^3 + ";
          out = \`\${out}\${j}\`;
          out += "^3";
        }
        nextIndex[i] += 1;
      }
    }
  }
  return out;
}`,
  python: `def taxicab(limit, bound):
    out = ""
    cubes = [0] * (bound + 1)
    nextIndex = [0] * (bound + 1)
    for i in range(1, bound + 1):
        cubes[i] = i * i * i
        nextIndex[i] = i
    count = 0
    while count < limit:
        least = cubes[bound] * 2 + 1
        hits = 0
        for i in range(1, bound + 1):
            j = nextIndex[i]
            if j <= bound:
                sum = cubes[i] + cubes[j]
                if sum < least:
                    least = sum
                    hits = 0
                if sum == least:
                    hits += 1
        if hits > 1:
            if count > 0:
                out += "\\n"
            out = f"{out}{least}"
            count += 1
        for i in range(1, bound + 1):
            j = nextIndex[i]
            if j <= bound and cubes[i] + cubes[j] == least:
                if hits > 1:
                    out += " = "
                    out = f"{out}{i}"
                    out += "^3 + "
                    out = f"{out}{j}"
                    out += "^3"
                nextIndex[i] += 1
    return out`,
  go: `func taxicab(limit int, bound int) string {
  out := ""
  cubes := make([]int, bound + 1)
  nextIndex := make([]int, bound + 1)
  for i := 1; i < bound + 1; i++ {
    cubes[i] = i * i * i
    nextIndex[i] = i
  }
  count := 0
  for count < limit {
    least := cubes[bound] * 2 + 1
    hits := 0
    for i := 1; i < bound + 1; i++ {
      j := nextIndex[i]
      if j <= bound {
        sum := cubes[i] + cubes[j]
        if sum < least {
          least = sum
          hits = 0
        }
        if sum == least {
          hits += 1
        }
      }
    }
    if hits > 1 {
      if count > 0 {
        out += "\\n"
      }
      out = fmt.Sprintf("%v%v", out, least)
      count += 1
    }
    for i := 1; i < bound + 1; i++ {
      j := nextIndex[i]
      if j <= bound && cubes[i] + cubes[j] == least {
        if hits > 1 {
          out += " = "
          out = fmt.Sprintf("%v%v", out, i)
          out += "^3 + "
          out = fmt.Sprintf("%v%v", out, j)
          out += "^3"
        }
        nextIndex[i] += 1
      }
    }
  }
  return out
}`,
  rust: `fn taxicab(limit: i64, bound: i64) -> String {
  let mut out = String::new();
  let mut cubes = vec![0; (bound + 1) as usize];
  let mut nextIndex = vec![0; (bound + 1) as usize];
  for i in 1..bound + 1 {
    cubes[(i) as usize] = i * i * i;
    nextIndex[(i) as usize] = i;
  }
  let mut count = 0;
  while count < limit {
    let mut least = cubes[(bound) as usize] * 2 + 1;
    let mut hits = 0;
    for i in 1..bound + 1 {
      let j = nextIndex[(i) as usize];
      if j <= bound {
        let sum = cubes[(i) as usize] + cubes[(j) as usize];
        if sum < least {
          least = sum;
          hits = 0;
        }
        if sum == least {
          hits += 1;
        }
      }
    }
    if hits > 1 {
      if count > 0 {
        out.push_str("\\n");
      }
      out = format!("{}{}", out, least);
      count += 1;
    }
    for i in 1..bound + 1 {
      let j = nextIndex[(i) as usize];
      if j <= bound && cubes[(i) as usize] + cubes[(j) as usize] == least {
        if hits > 1 {
          out.push_str(" = ");
          out = format!("{}{}", out, i);
          out.push_str("^3 + ");
          out = format!("{}{}", out, j);
          out.push_str("^3");
        }
        nextIndex[(i) as usize] += 1;
      }
    }
  }
  return out;
}`,
};
export const cubeSums = [task];
