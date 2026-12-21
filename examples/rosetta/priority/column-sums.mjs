// The thousands column has to carry 1 (M) to the fifth position.
// Try the carries into the hundreds and thousands columns. They determine
// O and N, then the units column fixes Y and the carry needed to infer R.
// Vary the leading digit of SEND, testing every possible value separately.
const [s, e, n, d, m, o, r, y] = [9, 5, 6, 7, 1, 0, 8, 2];
const send = 1000 * s + 100 * e + 10 * n + d;
const more = 1000 * m + 100 * o + 10 * r + e;
const total = 10000 * m + 1000 * o + 100 * n + 10 * e + y;
if (send + more !== total || new Set([s, e, n, d, m, o, r, y]).size !== 8) {
  throw new Error('Invalid addition certificate');
}
const leads = Array.from({ length: 9 }, (_, i) => i + 1);
const money = {
  pageid: 18433,
  revision: 420455,
  name: 'addition',
  inputs: leads.map((lead) => [lead]),
  expected: leads.map((lead) =>
    lead === s ? [send, more, total].join(' ') : ''
  ),
  javascript: `function addition(lead) {
  const digits = new Array(8).fill(0);
  let result = "";
  for (let thousands = 0; thousands <= 1; thousands++) {
    const o = lead + 1 + thousands - 10;
    if (o >= 0) {
      for (let e = 0; e < 10; e++) {
        for (let hundreds = 0; hundreds <= 1; hundreds++) {
          const n = e + o + hundreds - 10 * thousands;
          if (n >= 0 && n < 10) {
            for (let d = 0; d < 10; d++) {
              const y = (d + e) % 10;
              const r = e + 10 * hundreds - n - Math.floor((d + e) / 10);
              if (r >= 0 && r < 10) {
                digits[0] = lead;
                digits[1] = e;
                digits[2] = n;
                digits[3] = d;
                digits[4] = 1;
                digits[5] = o;
                digits[6] = r;
                digits[7] = y;
                let unique = 1;
                for (let i = 0; i < 8; i++) {
                  for (let j = 0; j < i; j++) {
                    if (digits[i] === digits[j]) {
                      unique = 0;
                    }
                  }
                }
                if (unique === 1) {
                  const send = lead * 1000 + e * 100 + n * 10 + d;
                  const more = 1000 + o * 100 + r * 10 + e;
                  const money = send + more;
                  result = \`\${result}\${send} \${more} \${money}\`;
                }
              }
            }
          }
        }
      }
    }
  }
  return result;
}`,
  python: `def addition(lead):
    digits = [0] * 8
    result = ""
    for thousands in range(2):
        o = lead + 1 + thousands - 10
        if o >= 0:
            for e in range(10):
                for hundreds in range(2):
                    n = e + o + hundreds - 10 * thousands
                    if n >= 0 and n < 10:
                        for d in range(10):
                            y = (d + e) % 10
                            r = e + 10 * hundreds - n - (d + e) // 10
                            if r >= 0 and r < 10:
                                digits[0] = lead
                                digits[1] = e
                                digits[2] = n
                                digits[3] = d
                                digits[4] = 1
                                digits[5] = o
                                digits[6] = r
                                digits[7] = y
                                unique = 1
                                for i in range(8):
                                    for j in range(i):
                                        if digits[i] == digits[j]:
                                            unique = 0
                                if unique == 1:
                                    send = lead * 1000 + e * 100 + n * 10 + d
                                    more = 1000 + o * 100 + r * 10 + e
                                    money = send + more
                                    result = f"{result}{send} {more} {money}"
    return result`,
  go: `func addition(lead int) string {
  digits := make([]int, 8)
  result := ""
  for thousands := 0; thousands < 2; thousands++ {
    o := lead + 1 + thousands - 10
    if o >= 0 {
      for e := 0; e < 10; e++ {
        for hundreds := 0; hundreds < 2; hundreds++ {
          n := e + o + hundreds - 10 * thousands
          if n >= 0 && n < 10 {
            for d := 0; d < 10; d++ {
              y := (d + e) % 10
              r := e + 10 * hundreds - n - (d + e) / 10
              if r >= 0 && r < 10 {
                digits[0] = lead
                digits[1] = e
                digits[2] = n
                digits[3] = d
                digits[4] = 1
                digits[5] = o
                digits[6] = r
                digits[7] = y
                unique := 1
                for i := 0; i < 8; i++ {
                  for j := 0; j < i; j++ {
                    if digits[i] == digits[j] {
                      unique = 0
                    }
                  }
                }
                if unique == 1 {
                  send := lead * 1000 + e * 100 + n * 10 + d
                  more := 1000 + o * 100 + r * 10 + e
                  money := send + more
                  result = fmt.Sprintf("%v%v %v %v", result, send, more, money)
                }
              }
            }
          }
        }
      }
    }
  }
  return result
}`,
  rust: `fn addition(lead: i64) -> String {
  let mut digits = vec![0; 8];
  let mut result = String::new();
  for thousands in 0..2 {
    let o = lead + 1 + thousands - 10;
    if o >= 0 {
      for e in 0..10 {
        for hundreds in 0..2 {
          let n = e + o + hundreds - 10 * thousands;
          if n >= 0 && n < 10 {
            for d in 0..10 {
              let y = (d + e) % 10;
              let r = e + 10 * hundreds - n - (d + e) / 10;
              if r >= 0 && r < 10 {
                digits[0] = lead;
                digits[1] = e;
                digits[2] = n;
                digits[3] = d;
                digits[4] = 1;
                digits[5] = o;
                digits[6] = r;
                digits[7] = y;
                let mut unique = 1;
                for i in 0..8 {
                  for j in 0..i {
                    if digits[i as usize] == digits[j as usize] {
                      unique = 0;
                    }
                  }
                }
                if unique == 1 {
                  let send = lead * 1000 + e * 100 + n * 10 + d;
                  let more = 1000 + o * 100 + r * 10 + e;
                  let money = send + more;
                  result = format!("{}{} {} {}", result, send, more, money);
                }
              }
            }
          }
        }
      }
    }
  }
  return result;
}`,
};
export const columnSums = [money];
