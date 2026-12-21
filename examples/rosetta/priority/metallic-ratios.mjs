import assert from 'node:assert/strict';
import { render } from './decimal-suffixes.mjs';

const inputs = [...Array.from({ length: 10 }, (_, b) => [b, 32]), [1, 256]];

// Check the stopping iteration with exact integers. Independently bracket
// the positive quadratic root between the two adjacent half-unit boundaries.
function expected([coefficient, places]) {
  const b = BigInt(coefficient);
  const scale = 10n ** BigInt(places);
  const terms = [1n, 1n];
  let previous = 0n;
  let answer;
  for (let n = 1; n <= 1024; n++) {
    const denominator = terms[n - 1];
    const numerator = terms[n];
    const rounded = (2n * scale * numerator + denominator) / (2n * denominator);
    if (!answer && rounded === previous) {
      const center = 2n * rounded - b * scale;
      const square = (b * b + 4n) * scale ** 2n;
      assert.ok((center - 1n) ** 2n < square && square < (center + 1n) ** 2n);
      answer = `${render(rounded, places)} at ${n}`;
    }
    if (answer && terms.length >= 15) {
      return `${terms.slice(0, 15).join(' ')} = ${answer}`;
    }
    terms.push(b * numerator + denominator);
    previous = rounded;
  }
  throw new Error('Metallic ratio did not converge');
}

// Adjacent ratios differ by b divided by the product of their denominators.
// At fewer than half the requested digits a nonzero b precludes agreement.
// Keep the guard digit for half-up rounding, including carry through nines.
export const metallicRatios = {
  pageid: 12619,
  revision: 417455,
  name: 'metallic',
  inputs,
  expected: inputs.map(expected),
  javascript: `function metallic(b, places) {
  let out = "";
  let result = "";
  const lower = new Array(4 * places + 2).fill(0);
  const upper = new Array(4 * places + 2).fill(0);
  const rest = new Array(4 * places + 2).fill(0);
  const digits = new Array(places + 2).fill(0);
  lower[0] = 1;
  upper[0] = 1;
  let width = 1;
  let last = "";
  for (let n = 1; n < places * 4; n++) {
    if (n <= 15) {
      if (n > 1) {
        out += " ";
      }
      let pos = width - 1;
      while (pos > 0 && lower[pos] === 0) {
        pos -= 1;
      }
      while (pos >= 0) {
        out = \`\${out}\${lower[pos]}\`;
        pos -= 1;
      }
    }
    if (result === "" && (b === 0 || 2 * width >= places)) {
      for (let i = 0; i < width + 1; i++) {
        rest[i] = upper[i];
      }
      for (let place = 0; place < places + 2; place++) {
        let digit = 0;
        while (digit <= 10) {
          let k = width;
          while (k > 0 && rest[k] === lower[k]) {
            k -= 1;
          }
          if (rest[k] < lower[k]) {
            break;
          }
          let borrow = 0;
          for (let j = 0; j < width + 1; j++) {
            let delta = rest[j] - lower[j] - borrow;
            borrow = 0;
            if (delta < 0) {
              delta += 10;
              borrow = 1;
            }
            rest[j] = delta;
          }
          digit += 1;
        }
        digits[place] = digit;
        let shiftpos = width;
        while (shiftpos > 0) {
          rest[shiftpos] = rest[shiftpos - 1];
          shiftpos -= 1;
        }
        rest[0] = 0;
      }
      let cursor = places + 1;
      if (digits[cursor] >= 5) {
        cursor -= 1;
        while (digits[cursor] === 9) {
          digits[cursor] = 0;
          cursor -= 1;
        }
        digits[cursor] += 1;
      }
      let current = \`\${digits[0]}.\`;
      for (let d = 1; d < places + 1; d++) {
        current = \`\${current}\${digits[d]}\`;
      }
      if (current === last) {
        result = \`\${current} at \${n}\`;
      }
      last = current;
    }
    if (n >= 15 && result !== "") {
      return \`\${out} = \${result}\`;
    }
    let carry = 0;
    for (let i = 0; i < width; i++) {
      const value = b * upper[i] + lower[i] + carry;
      lower[i] = upper[i];
      upper[i] = value % 10;
      carry = Math.floor(value / 10);
    }
    if (carry > 0) {
      upper[width] = carry;
      width += 1;
    }
  }
  return "no convergence";
}`,
  python: `def metallic(b, places):
    out = ""
    result = ""
    lower = [0] * (4 * places + 2)
    upper = [0] * (4 * places + 2)
    rest = [0] * (4 * places + 2)
    digits = [0] * (places + 2)
    lower[0] = 1
    upper[0] = 1
    width = 1
    last = ""
    for n in range(1, places * 4):
        if n <= 15:
            if n > 1:
                out += " "
            pos = width - 1
            while pos > 0 and lower[pos] == 0:
                pos -= 1
            while pos >= 0:
                out = f"{out}{lower[pos]}"
                pos -= 1
        if result == "" and (b == 0 or 2 * width >= places):
            for i in range(0, width + 1):
                rest[i] = upper[i]
            for place in range(0, places + 2):
                digit = 0
                while digit <= 10:
                    k = width
                    while k > 0 and rest[k] == lower[k]:
                        k -= 1
                    if rest[k] < lower[k]:
                        break
                    borrow = 0
                    for j in range(0, width + 1):
                        delta = rest[j] - lower[j] - borrow
                        borrow = 0
                        if delta < 0:
                            delta += 10
                            borrow = 1
                        rest[j] = delta
                    digit += 1
                digits[place] = digit
                shiftpos = width
                while shiftpos > 0:
                    rest[shiftpos] = rest[shiftpos - 1]
                    shiftpos -= 1
                rest[0] = 0
            cursor = places + 1
            if digits[cursor] >= 5:
                cursor -= 1
                while digits[cursor] == 9:
                    digits[cursor] = 0
                    cursor -= 1
                digits[cursor] += 1
            current = f"{digits[0]}."
            for d in range(1, places + 1):
                current = f"{current}{digits[d]}"
            if current == last:
                result = f"{current} at {n}"
            last = current
        if n >= 15 and result != "":
            return f"{out} = {result}"
        carry = 0
        for i in range(0, width):
            value = b * upper[i] + lower[i] + carry
            lower[i] = upper[i]
            upper[i] = value % 10
            carry = value // 10
        if carry > 0:
            upper[width] = carry
            width += 1
    return "no convergence"`,
  go: `func metallic(b int, places int) string {
  out := ""
  result := ""
  lower := make([]int, 4 * places + 2)
  upper := make([]int, 4 * places + 2)
  rest := make([]int, 4 * places + 2)
  digits := make([]int, places + 2)
  lower[0] = 1
  upper[0] = 1
  width := 1
  last := ""
  for n := 1; n < places * 4; n++ {
    if n <= 15 {
      if n > 1 {
        out += " "
      }
      pos := width - 1
      for pos > 0 && lower[pos] == 0 {
        pos -= 1
      }
      for pos >= 0 {
        out = fmt.Sprintf("%v%v", out, lower[pos])
        pos -= 1
      }
    }
    if result == "" && (b == 0 || 2 * width >= places) {
      for i := 0; i < width + 1; i++ {
        rest[i] = upper[i]
      }
      for place := 0; place < places + 2; place++ {
        digit := 0
        for digit <= 10 {
          k := width
          for k > 0 && rest[k] == lower[k] {
            k -= 1
          }
          if rest[k] < lower[k] {
            break
          }
          borrow := 0
          for j := 0; j < width + 1; j++ {
            delta := rest[j] - lower[j] - borrow
            borrow = 0
            if delta < 0 {
              delta += 10
              borrow = 1
            }
            rest[j] = delta
          }
          digit += 1
        }
        digits[place] = digit
        shiftpos := width
        for shiftpos > 0 {
          rest[shiftpos] = rest[shiftpos - 1]
          shiftpos -= 1
        }
        rest[0] = 0
      }
      cursor := places + 1
      if digits[cursor] >= 5 {
        cursor -= 1
        for digits[cursor] == 9 {
          digits[cursor] = 0
          cursor -= 1
        }
        digits[cursor] += 1
      }
      current := fmt.Sprintf("%v.", digits[0])
      for d := 1; d < places + 1; d++ {
        current = fmt.Sprintf("%v%v", current, digits[d])
      }
      if current == last {
        result = fmt.Sprintf("%v at %v", current, n)
      }
      last = current
    }
    if n >= 15 && result != "" {
      return fmt.Sprintf("%v = %v", out, result)
    }
    carry := 0
    for i := 0; i < width; i++ {
      value := b * upper[i] + lower[i] + carry
      lower[i] = upper[i]
      upper[i] = value % 10
      carry = value / 10
    }
    if carry > 0 {
      upper[width] = carry
      width += 1
    }
  }
  return "no convergence"
}`,
  rust: `fn metallic(b: i64, places: i64) -> String {
  let mut out = String::from("");
  let mut result = String::from("");
  let mut lower = vec![0; (4 * places + 2) as usize];
  let mut upper = vec![0; (4 * places + 2) as usize];
  let mut rest = vec![0; (4 * places + 2) as usize];
  let mut digits = vec![0; (places + 2) as usize];
  lower[0] = 1;
  upper[0] = 1;
  let mut width = 1;
  let mut last = String::from("");
  for n in 1..places * 4 {
    if n <= 15 {
      if n > 1 {
        out.push_str(" ");
      }
      let mut pos = width - 1;
      while pos > 0 && lower[pos as usize] == 0 {
        pos -= 1;
      }
      while pos >= 0 {
        out = format!("{}{}", out, lower[pos as usize]);
        pos -= 1;
      }
    }
    if result == "" && (b == 0 || 2 * width >= places) {
      for i in 0..width + 1 {
        rest[i as usize] = upper[i as usize];
      }
      for place in 0..places + 2 {
        let mut digit = 0;
        while digit <= 10 {
          let mut k = width;
          while k > 0 && rest[k as usize] == lower[k as usize] {
            k -= 1;
          }
          if rest[k as usize] < lower[k as usize] {
            break;
          }
          let mut borrow = 0;
          for j in 0..width + 1 {
            let mut delta = rest[j as usize] - lower[j as usize] - borrow;
            borrow = 0;
            if delta < 0 {
              delta += 10;
              borrow = 1;
            }
            rest[j as usize] = delta;
          }
          digit += 1;
        }
        digits[place as usize] = digit;
        let mut shiftpos = width;
        while shiftpos > 0 {
          rest[shiftpos as usize] = rest[(shiftpos - 1) as usize];
          shiftpos -= 1;
        }
        rest[0] = 0;
      }
      let mut cursor = places + 1;
      if digits[cursor as usize] >= 5 {
        cursor -= 1;
        while digits[cursor as usize] == 9 {
          digits[cursor as usize] = 0;
          cursor -= 1;
        }
        digits[cursor as usize] += 1;
      }
      let mut current = format!("{}.", digits[0]);
      for d in 1..places + 1 {
        current = format!("{}{}", current, digits[d as usize]);
      }
      if current == last {
        result = format!("{} at {}", current, n);
      }
      last = current;
    }
    if n >= 15 && result != "" {
      return format!("{} = {}", out, result);
    }
    let mut carry = 0;
    for i in 0..width {
      let value = b * upper[i as usize] + lower[i as usize] + carry;
      lower[i as usize] = upper[i as usize];
      upper[i as usize] = value % 10;
      carry = value / 10;
    }
    if carry > 0 {
      upper[width as usize] = carry;
      width += 1;
    }
  }
  return String::from("no convergence");
}`,
};
