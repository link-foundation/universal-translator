// Mark every sum of two members of twin pairs. Independently
// scan each target for a complement, including doubling a member.
function expected([limit, one]) {
  function prime(n) {
    if (n < 2) {
      return n === 1 && one === 1;
    }
    for (let d = 2; d * d <= n; d++) {
      if (n % d === 0) {
        return false;
      }
    }
    return true;
  }
  const twins = new Set();
  for (let i = 1; i <= limit; i += 2) {
    if (prime(i) && prime(i + 2)) {
      twins.add(i);
      twins.add(i + 2);
    }
  }
  const members = [...twins];
  const missing = [];
  for (let n = 2; n <= limit; n += 2) {
    if (!members.some((p) => twins.has(n - p))) {
      missing.push(n);
    }
  }
  return missing.join(' ');
}
const inputs = [10, 5000, 10000].flatMap((n) => [
  [n, 0],
  [n, 1],
]);
const task = {
  pageid: 18275,
  revision: 420822,
  inputs,
  expected: inputs.map(expected),
  name: `missing`,
  javascript: `function missing(limit, one) {
  const composite = new Array(limit + 3).fill(0);
  composite[1] = 1 - one;
  let p = 2;
  while (p * p <= limit + 2) {
    let multiple = p * p;
    while (multiple <= limit + 2) {
      composite[multiple] = 1;
      multiple += p;
    }
    p += 1;
  }
  const members = new Array(limit).fill(0);
  const hit = new Array(limit + 1).fill(0);
  let count = 0;
  let n = 1;
  while (n < limit) {
    if (composite[n] === 0) {
      let twin = 0;
      if (composite[n + 2] === 0) {
        twin = 1;
      }
      if (n > 2 && composite[n - 2] === 0) {
        twin = 1;
      }
      if (twin === 1) {
        members[count] = n;
        count += 1;
        let j = 0;
        while (j < count && n + members[j] <= limit) {
          hit[n + members[j]] = 1;
          j += 1;
        }
      }
    }
    n += 2;
  }
  let out = "";
  let goal = 2;
  while (goal <= limit) {
    if (hit[goal] === 0) {
      if (out !== "") {
        out += " ";
      }
      out = \`\${out}\${goal}\`;
    }
    goal += 2;
  }
  return out;
}`,
  python: `def missing(limit, one):
    composite = [0] * (limit + 3)
    composite[1] = 1 - one
    p = 2
    while p * p <= limit + 2:
        multiple = p * p
        while multiple <= limit + 2:
            composite[multiple] = 1
            multiple += p
        p += 1
    members = [0] * (limit)
    hit = [0] * (limit + 1)
    count = 0
    n = 1
    while n < limit:
        if composite[n] == 0:
            twin = 0
            if composite[n + 2] == 0:
                twin = 1
            if n > 2 and composite[n - 2] == 0:
                twin = 1
            if twin == 1:
                members[count] = n
                count += 1
                j = 0
                while j < count and n + members[j] <= limit:
                    hit[n + members[j]] = 1
                    j += 1
        n += 2
    out = ""
    goal = 2
    while goal <= limit:
        if hit[goal] == 0:
            if out != "":
                out += " "
            out = f"{out}{goal}"
        goal += 2
    return out`,
  go: `func missing(limit int, one int) string {
  composite := make([]int, limit + 3)
  composite[1] = 1 - one
  p := 2
  for p * p <= limit + 2 {
    multiple := p * p
    for multiple <= limit + 2 {
      composite[multiple] = 1
      multiple += p
    }
    p += 1
  }
  members := make([]int, limit)
  hit := make([]int, limit + 1)
  count := 0
  n := 1
  for n < limit {
    if composite[n] == 0 {
      twin := 0
      if composite[n + 2] == 0 {
        twin = 1
      }
      if n > 2 && composite[n - 2] == 0 {
        twin = 1
      }
      if twin == 1 {
        members[count] = n
        count += 1
        j := 0
        for j < count && n + members[j] <= limit {
          hit[n + members[j]] = 1
          j += 1
        }
      }
    }
    n += 2
  }
  out := ""
  goal := 2
  for goal <= limit {
    if hit[goal] == 0 {
      if out != "" {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, goal)
    }
    goal += 2
  }
  return out
}`,
  rust: `fn missing(limit: i64, one: i64) -> String {
  let mut composite = vec![0; (limit + 3) as usize];
  composite[(1) as usize] = 1 - one;
  let mut p = 2;
  while p * p <= limit + 2 {
    let mut multiple = p * p;
    while multiple <= limit + 2 {
      composite[(multiple) as usize] = 1;
      multiple += p;
    }
    p += 1;
  }
  let mut members = vec![0; (limit) as usize];
  let mut hit = vec![0; (limit + 1) as usize];
  let mut count = 0;
  let mut n = 1;
  while n < limit {
    if composite[(n) as usize] == 0 {
      let mut twin = 0;
      if composite[(n + 2) as usize] == 0 {
        twin = 1;
      }
      if n > 2 && composite[(n - 2) as usize] == 0 {
        twin = 1;
      }
      if twin == 1 {
        members[(count) as usize] = n;
        count += 1;
        let mut j = 0;
        while j < count && n + members[(j) as usize] <= limit {
          hit[(n + members[(j) as usize]) as usize] = 1;
          j += 1;
        }
      }
    }
    n += 2;
  }
  let mut out = String::new();
  let mut goal = 2;
  while goal <= limit {
    if hit[(goal) as usize] == 0 {
      if out != "" {
        out.push_str(" ");
      }
      out = format!("{}{}", out, goal);
    }
    goal += 2;
  }
  return out;
}`,
};
export const twinSums = [task];
