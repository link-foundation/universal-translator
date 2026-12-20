// The sign selects Cullen or Woodall numbers. Accumulate powers
// by doubling and compare with the closed forms at each index.
const inputs = [
  [1, 1],
  [-1, 1],
  [1, 20],
  [-1, 20],
];
function expected([offset, length]) {
  return Array.from({ length }, (_, i) => (i + 1) * 2 ** (i + 1) + offset).join(
    ' '
  );
}
const task = {
  pageid: 14103,
  revision: 417999,
  inputs,
  expected: inputs.map(expected),
  name: `offsets`,
  javascript: `function offsets(offset, length) {
  let out = "";
  let power = 1;
  for (let n = 1; n < length + 1; n++) {
    power = power * 2;
    const term = n * power + offset;
    if (n > 1) {
      out += " ";
    }
    out = \`\${out}\${term}\`;
  }
  return out;
}`,
  python: `def offsets(offset, length):
    out = ""
    power = 1
    for n in range(1, length + 1):
        power = power * 2
        term = n * power + offset
        if n > 1:
            out += " "
        out = f"{out}{term}"
    return out`,
  go: `func offsets(offset int, length int) string {
  out := ""
  power := 1
  for n := 1; n < length + 1; n++ {
    power = power * 2
    term := n * power + offset
    if n > 1 {
      out += " "
    }
    out = fmt.Sprintf("%v%v", out, term)
  }
  return out
}`,
  rust: `fn offsets(offset: i64, length: i64) -> String {
  let mut out = String::new();
  let mut power = 1;
  for n in 1..length + 1 {
    power = power * 2;
    let term = n * power + offset;
    if n > 1 {
      out.push_str(" ");
    }
    out = format!("{}{}", out, term);
  }
  return out;
}`,
};
export const offsetPowers = [task];
