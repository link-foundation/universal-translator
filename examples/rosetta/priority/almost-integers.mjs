// ln(2) = sum 1/(k*2^k). Each truncated term loses <1 scaled
// unit. After 300 terms the scaled tail is <1. Bound h(n) from
// both sides before emitting any of the twelve fractional digits.
const inputs = [[1], [18]];
function expected([limit]) {
  const scale = 10n ** 80n;
  let log = 0n;
  for (let k = 1n; k <= 300n; k++) {
    log += scale / (k * 2n ** k);
  }
  const rows = [];
  let factorial = 1n;
  for (let n = 1n; n <= BigInt(limit); n++) {
    factorial *= n;
    const evaluate = (d) =>
      (factorial * 10n ** 12n * scale ** (n + 1n)) / (2n * d ** (n + 1n));
    const value = evaluate(log);
    if (value !== evaluate(log + 301n)) {
      throw new Error('Insufficient precision');
    }
    const text = String(value);
    rows.push(
      `${n} ${text.slice(0, -12)}.${text.slice(
        -12
      )}${['0', '9'].includes(text.at(-12)) ? ' yes' : ' no'}`
    );
  }
  return rows.join('\n');
}
// Start with 1/2, then multiply by log2(e) and n at each step.
// The constant is floor(10^48 / ln(2)), least significant limb first.
// Base 1000 keeps even 17 overlapping products times 18 within i32.
// Keep 48 decimal places throughout, then truncate to 12 for display.
const task = {
  pageid: 9850,
  revision: 417896,
  inputs,
  expected: inputs.map(expected),
  name: `hickerson`,
  javascript: `function hickerson(limit) {
  let out = "";
  const reciprocal = new Array(17).fill(0);
  reciprocal[0] = 152;
  reciprocal[1] = 954;
  reciprocal[2] = 645;
  reciprocal[3] = 426;
  reciprocal[4] = 137;
  reciprocal[5] = 892;
  reciprocal[6] = 1;
  reciprocal[7] = 681;
  reciprocal[8] = 924;
  reciprocal[9] = 359;
  reciprocal[10] = 407;
  reciprocal[11] = 963;
  reciprocal[12] = 888;
  reciprocal[13] = 40;
  reciprocal[14] = 695;
  reciprocal[15] = 442;
  reciprocal[16] = 1;
  const value = new Array(24).fill(0);
  const work = new Array(41).fill(0);
  value[15] = 500;
  for (let n = 0; n < limit + 1; n++) {
    let multiplier = n;
    if (n === 0) {
      multiplier = 1;
    }
    for (let k = 0; k < 41; k++) {
      work[k] = 0;
    }
    for (let i = 0; i < 24; i++) {
      for (let j = 0; j < 17; j++) {
        work[i + j] += value[i] * reciprocal[j] * multiplier;
      }
    }
    for (let k = 0; k < 40; k++) {
      work[k + 1] += Math.floor(work[k] / 1000);
      work[k] = work[k] % 1000;
    }
    for (let i = 0; i < 24; i++) {
      value[i] = work[i + 16];
    }
    if (n > 0) {
      if (n > 1) {
        out += "\\n";
      }
      out = \`\${out}\${n}\`;
      out += " ";
      let top = 23;
      while (top > 16 && value[top] === 0) {
        top -= 1;
      }
      out = \`\${out}\${value[top]}\`;
      while (top > 12) {
        top -= 1;
        if (top === 15) {
          out += ".";
        }
        let divisor = 100;
        while (divisor > 0) {
          const digit = Math.floor(value[top] / divisor) % 10;
          out = \`\${out}\${digit}\`;
          divisor = Math.floor(divisor / 10);
        }
      }
      const first = Math.floor(value[15] / 100);
      if (first === 0 || first === 9) {
        out += " yes";
      } else {
        out += " no";
      }
    }
  }
  return out;
}`,
  python: `def hickerson(limit):
    out = ""
    reciprocal = [0] * (17)
    reciprocal[0] = 152
    reciprocal[1] = 954
    reciprocal[2] = 645
    reciprocal[3] = 426
    reciprocal[4] = 137
    reciprocal[5] = 892
    reciprocal[6] = 1
    reciprocal[7] = 681
    reciprocal[8] = 924
    reciprocal[9] = 359
    reciprocal[10] = 407
    reciprocal[11] = 963
    reciprocal[12] = 888
    reciprocal[13] = 40
    reciprocal[14] = 695
    reciprocal[15] = 442
    reciprocal[16] = 1
    value = [0] * (24)
    work = [0] * (41)
    value[15] = 500
    for n in range(0, limit + 1):
        multiplier = n
        if n == 0:
            multiplier = 1
        for k in range(0, 41):
            work[k] = 0
        for i in range(0, 24):
            for j in range(0, 17):
                work[i + j] += value[i] * reciprocal[j] * multiplier
        for k in range(0, 40):
            work[k + 1] += work[k] // 1000
            work[k] = work[k] % 1000
        for i in range(0, 24):
            value[i] = work[i + 16]
        if n > 0:
            if n > 1:
                out += "\\n"
            out = f"{out}{n}"
            out += " "
            top = 23
            while top > 16 and value[top] == 0:
                top -= 1
            out = f"{out}{value[top]}"
            while top > 12:
                top -= 1
                if top == 15:
                    out += "."
                divisor = 100
                while divisor > 0:
                    digit = value[top] // divisor % 10
                    out = f"{out}{digit}"
                    divisor = divisor // 10
            first = value[15] // 100
            if first == 0 or first == 9:
                out += " yes"
            else:
                out += " no"
    return out`,
  go: `func hickerson(limit int) string {
  out := ""
  reciprocal := make([]int, 17)
  reciprocal[0] = 152
  reciprocal[1] = 954
  reciprocal[2] = 645
  reciprocal[3] = 426
  reciprocal[4] = 137
  reciprocal[5] = 892
  reciprocal[6] = 1
  reciprocal[7] = 681
  reciprocal[8] = 924
  reciprocal[9] = 359
  reciprocal[10] = 407
  reciprocal[11] = 963
  reciprocal[12] = 888
  reciprocal[13] = 40
  reciprocal[14] = 695
  reciprocal[15] = 442
  reciprocal[16] = 1
  value := make([]int, 24)
  work := make([]int, 41)
  value[15] = 500
  for n := 0; n < limit + 1; n++ {
    multiplier := n
    if n == 0 {
      multiplier = 1
    }
    for k := 0; k < 41; k++ {
      work[k] = 0
    }
    for i := 0; i < 24; i++ {
      for j := 0; j < 17; j++ {
        work[i + j] += value[i] * reciprocal[j] * multiplier
      }
    }
    for k := 0; k < 40; k++ {
      work[k + 1] += work[k] / 1000
      work[k] = work[k] % 1000
    }
    for i := 0; i < 24; i++ {
      value[i] = work[i + 16]
    }
    if n > 0 {
      if n > 1 {
        out += "\\n"
      }
      out = fmt.Sprintf("%v%v", out, n)
      out += " "
      top := 23
      for top > 16 && value[top] == 0 {
        top -= 1
      }
      out = fmt.Sprintf("%v%v", out, value[top])
      for top > 12 {
        top -= 1
        if top == 15 {
          out += "."
        }
        divisor := 100
        for divisor > 0 {
          digit := value[top] / divisor % 10
          out = fmt.Sprintf("%v%v", out, digit)
          divisor = divisor / 10
        }
      }
      first := value[15] / 100
      if first == 0 || first == 9 {
        out += " yes"
      } else {
        out += " no"
      }
    }
  }
  return out
}`,
  rust: `fn hickerson(limit: i64) -> String {
  let mut out = String::new();
  let mut reciprocal = vec![0; (17) as usize];
  reciprocal[(0) as usize] = 152;
  reciprocal[(1) as usize] = 954;
  reciprocal[(2) as usize] = 645;
  reciprocal[(3) as usize] = 426;
  reciprocal[(4) as usize] = 137;
  reciprocal[(5) as usize] = 892;
  reciprocal[(6) as usize] = 1;
  reciprocal[(7) as usize] = 681;
  reciprocal[(8) as usize] = 924;
  reciprocal[(9) as usize] = 359;
  reciprocal[(10) as usize] = 407;
  reciprocal[(11) as usize] = 963;
  reciprocal[(12) as usize] = 888;
  reciprocal[(13) as usize] = 40;
  reciprocal[(14) as usize] = 695;
  reciprocal[(15) as usize] = 442;
  reciprocal[(16) as usize] = 1;
  let mut value = vec![0; (24) as usize];
  let mut work = vec![0; (41) as usize];
  value[(15) as usize] = 500;
  for n in 0..limit + 1 {
    let mut multiplier = n;
    if n == 0 {
      multiplier = 1;
    }
    for k in 0..41 {
      work[(k) as usize] = 0;
    }
    for i in 0..24 {
      for j in 0..17 {
        work[(i + j) as usize] += value[(i) as usize] * reciprocal[(j) as usize] * multiplier;
      }
    }
    for k in 0..40 {
      work[(k + 1) as usize] += work[(k) as usize] / 1000;
      work[(k) as usize] = work[(k) as usize] % 1000;
    }
    for i in 0..24 {
      value[(i) as usize] = work[(i + 16) as usize];
    }
    if n > 0 {
      if n > 1 {
        out.push_str("\\n");
      }
      out = format!("{}{}", out, n);
      out.push_str(" ");
      let mut top = 23;
      while top > 16 && value[(top) as usize] == 0 {
        top -= 1;
      }
      out = format!("{}{}", out, value[(top) as usize]);
      while top > 12 {
        top -= 1;
        if top == 15 {
          out.push_str(".");
        }
        let mut divisor = 100;
        while divisor > 0 {
          let digit = value[(top) as usize] / divisor % 10;
          out = format!("{}{}", out, digit);
          divisor = divisor / 10;
        }
      }
      let first = value[(15) as usize] / 100;
      if first == 0 || first == 9 {
        out.push_str(" yes");
      } else {
        out.push_str(" no");
      }
    }
  }
  return out;
}`,
};
export const almostIntegers = [task];
