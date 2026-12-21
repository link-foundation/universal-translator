// Four ascending digits encode a die, repeated faces allowed.
const dice = [];
for (let a = 1; a <= 4; a++) {
  for (let b = a; b <= 4; b++) {
    for (let c = b; c <= 4; c++) {
      for (let d = c; d <= 4; d++) {
        dice.push(1000 * a + 100 * b + 10 * c + d);
      }
    }
  }
}
function rings([values, length]) {
  const beats = values.map((x) =>
    values.filter((y) => {
      let score = 0;
      for (const a of String(x)) {
        for (const b of String(y)) {
          score += Math.sign(Number(b) - Number(a));
        }
      }
      return score > 0;
    })
  );
  function enumerate(path) {
    const choices = beats[values.indexOf(path.at(-1))];
    if (path.length === length) {
      return choices.includes(path[0]) ? [path.join(' ')] : [];
    }
    return choices
      .filter((v) => !path.includes(v))
      .flatMap((v) => enumerate([...path, v]));
  }
  return values.flatMap((v) => enumerate([v])).join('\n');
}
const inputs = [
  [dice, 3],
  [dice, 4],
];
const cycles = {
  pageid: 13032,
  revision: 417485,
  name: 'cycles',
  inputs,
  expected: inputs.map(rings),
  javascript: `function cycles(dice, length) {
  const n = dice.length;
  const less = new Array(n * n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let x = dice[i];
      let score = 0;
      while (x > 0) {
        let y = dice[j];
        while (y > 0) {
          if (x % 10 < y % 10) score++;
          if (x % 10 > y % 10) score--;
          y = Math.floor(y / 10);
        }
        x = Math.floor(x / 10);
      }
      if (score > 0) less[i * n + j] = 1;
    }
  }
  let out = "";
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (less[a * n + b] === 1) {
        for (let c = 0; c < n; c++) {
          if (less[b * n + c] === 1) {
            const p = dice[a];
            const q = dice[b];
            const r = dice[c];
            if (length === 3 && less[c * n + a] === 1) {
              if (out !== "") out += "\\n";
              out = \`\${out}\${p} \${q} \${r}\`;
            }
            if (length === 4) {
              for (let d = 0; d < n; d++) {
                if (less[c * n + d] === 1 && less[d * n + a] === 1) {
                  const s = dice[d];
                  if (out !== "") out += "\\n";
                  out = \`\${out}\${p} \${q} \${r} \${s}\`;
                }
              }
            }
          }
        }
      }
    }
  }
  return out;
}`,
  python: `def cycles(dice, length):
    n = len(dice)
    less = [0] * (n * n)
    for i in range(n):
        for j in range(n):
            x = dice[i]
            score = 0
            while x > 0:
                y = dice[j]
                while y > 0:
                    if x % 10 < y % 10:
                        score += 1
                    if x % 10 > y % 10:
                        score -= 1
                    y = y // 10
                x = x // 10
            if score > 0:
                less[i * n + j] = 1
    out = ""
    for a in range(n):
        for b in range(n):
            if less[a * n + b] == 1:
                for c in range(n):
                    if less[b * n + c] == 1:
                        p = dice[a]
                        q = dice[b]
                        r = dice[c]
                        if length == 3 and less[c * n + a] == 1:
                            if out != "":
                                out += "\\n"
                            out = f"{out}{p} {q} {r}"
                        if length == 4:
                            for d in range(n):
                                if less[c * n + d] == 1 and less[d * n + a] == 1:
                                    s = dice[d]
                                    if out != "":
                                        out += "\\n"
                                    out = f"{out}{p} {q} {r} {s}"
    return out`,
  go: `func cycles(dice []int, length int) string {
  n := len(dice)
  less := make([]int, n * n)
  for i := 0; i < n; i++ {
    for j := 0; j < n; j++ {
      x := dice[i]
      score := 0
      for x > 0 {
        y := dice[j]
        for y > 0 {
          if x % 10 < y % 10 { score++ }
          if x % 10 > y % 10 { score-- }
          y = y / 10
        }
        x = x / 10
      }
      if score > 0 { less[i * n + j] = 1 }
    }
  }
  out := ""
  for a := 0; a < n; a++ {
    for b := 0; b < n; b++ {
      if less[a * n + b] == 1 {
        for c := 0; c < n; c++ {
          if less[b * n + c] == 1 {
            p := dice[a]
            q := dice[b]
            r := dice[c]
            if length == 3 && less[c * n + a] == 1 {
              if out != "" { out += "\\n" }
              out = fmt.Sprintf("%v%v %v %v", out, p, q, r)
            }
            if length == 4 {
              for d := 0; d < n; d++ {
                if less[c * n + d] == 1 && less[d * n + a] == 1 {
                  s := dice[d]
                  if out != "" { out += "\\n" }
                  out = fmt.Sprintf("%v%v %v %v %v", out, p, q, r, s)
                }
              }
            }
          }
        }
      }
    }
  }
  return out
}`,
  rust: `fn cycles(dice: Vec<i64>, length: i64) -> String {
  let n = dice.len() as i64;
  let mut less = vec![0; (n * n) as usize];
  for i in 0..n {
    for j in 0..n {
      let mut x = dice[i as usize];
      let mut score = 0;
      while x > 0 {
        let mut y = dice[j as usize];
        while y > 0 {
          if x % 10 < y % 10 { score += 1; }
          if x % 10 > y % 10 { score -= 1; }
          y = y / 10;
        }
        x = x / 10;
      }
      if score > 0 { less[(i * n + j) as usize] = 1; }
    }
  }
  let mut out = String::new();
  for a in 0..n {
    for b in 0..n {
      if less[(a * n + b) as usize] == 1 {
        for c in 0..n {
          if less[(b * n + c) as usize] == 1 {
            let p = dice[a as usize];
            let q = dice[b as usize];
            let r = dice[c as usize];
            if length == 3 && less[(c * n + a) as usize] == 1 {
              if out != "" { out.push_str("\\n"); }
              out = format!("{}{} {} {}", out, p, q, r);
            }
            if length == 4 {
              for d in 0..n {
                if less[(c * n + d) as usize] == 1 && less[(d * n + a) as usize] == 1 {
                  let s = dice[d as usize];
                  if out != "" { out.push_str("\\n"); }
                  out = format!("{}{} {} {} {}", out, p, q, r, s);
                }
              }
            }
          }
        }
      }
    }
  }
  out
}`,
};
export const diceCycles = [cycles];
