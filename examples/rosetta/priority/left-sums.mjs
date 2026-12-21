// Sum exact factorials in ascending order for the oracle. The sources
// work backwards with s = k*s+1, storing decimal digits for n <= 110.
// For the length-only cases, bracket s between lo*10^shift and
// hi*10^shift with outward rounding. Require matching endpoint widths.
const inputs = [
  ...Array.from({ length: 11 }, (_, n) => [n, 0]),
  ...Array.from({ length: 10 }, (_, i) => [(i + 2) * 10, 0]),
  ...Array.from({ length: 10 }, (_, i) => [(i + 1) * 1000, 1]),
];
let fact = 1n,
  sum = 0n,
  k = 0n;
const expected = inputs.map(([n, lengthOnly]) => {
  while (k < n) {
    sum += fact;
    k++;
    fact *= k;
  }
  return lengthOnly ? String(String(sum).length) : String(sum);
});
const task = {
  pageid: 10067,
  revision: 420529,
  inputs,
  expected,
  name: `leftsum`,
  javascript: `function leftsum(n, lengthOnly) {
  let out = "";
  let k = n - 1;
  if (lengthOnly === 1) {
    let lo = 1;
    let hi = 1;
    let shift = 0;
    while (k > 0) {
      lo = lo * k;
      if (shift === 0) {
        lo += 1;
      }
      hi = hi * k + 1;
      while (hi >= 100000000000) {
        hi = Math.floor((hi + 9) / 10);
        lo = Math.floor(lo / 10);
        shift += 1;
      }
      k -= 1;
    }
    while (lo > 0) {
      lo = Math.floor(lo / 10);
      hi = Math.floor(hi / 10);
      shift += 1;
    }
    if (hi === 0) {
      out = \`\${out}\${shift}\`;
    } else {
      out += "ambiguous";
    }
  } else {
    const digits = new Array(200).fill(0);
    let length = 1;
    if (n > 0) {
      digits[0] = 1;
    }
    while (k > 0) {
      let carry = 1;
      for (let i = 0; i < length; i++) {
        const value = k * digits[i] + carry;
        digits[i] = value % 10;
        carry = Math.floor(value / 10);
      }
      while (carry > 0) {
        digits[length] = carry % 10;
        length += 1;
        carry = Math.floor(carry / 10);
      }
      k -= 1;
    }
    while (length > 0) {
      length -= 1;
      const digit = digits[length];
      out = \`\${out}\${digit}\`;
    }
  }
  return out;
}`,
  python: `def leftsum(n, lengthOnly):
    out = ""
    k = n - 1
    if lengthOnly == 1:
        lo = 1
        hi = 1
        shift = 0
        while k > 0:
            lo = lo * k
            if shift == 0:
                lo += 1
            hi = hi * k + 1
            while hi >= 100000000000:
                hi = (hi + 9) // 10
                lo = lo // 10
                shift += 1
            k -= 1
        while lo > 0:
            lo = lo // 10
            hi = hi // 10
            shift += 1
        if hi == 0:
            out = f"{out}{shift}"
        else:
            out += "ambiguous"
    else:
        digits = [0] * (200)
        length = 1
        if n > 0:
            digits[0] = 1
        while k > 0:
            carry = 1
            for i in range(0, length):
                value = k * digits[i] + carry
                digits[i] = value % 10
                carry = value // 10
            while carry > 0:
                digits[length] = carry % 10
                length += 1
                carry = carry // 10
            k -= 1
        while length > 0:
            length -= 1
            digit = digits[length]
            out = f"{out}{digit}"
    return out`,
  go: `func leftsum(n int, lengthOnly int) string {
  out := ""
  k := n - 1
  if lengthOnly == 1 {
    lo := 1
    hi := 1
    shift := 0
    for k > 0 {
      lo = lo * k
      if shift == 0 {
        lo += 1
      }
      hi = hi * k + 1
      for hi >= 100000000000 {
        hi = (hi + 9) / 10
        lo = lo / 10
        shift += 1
      }
      k -= 1
    }
    for lo > 0 {
      lo = lo / 10
      hi = hi / 10
      shift += 1
    }
    if hi == 0 {
      out = fmt.Sprintf("%v%v", out, shift)
    } else {
      out += "ambiguous"
    }
  } else {
    digits := make([]int, 200)
    length := 1
    if n > 0 {
      digits[0] = 1
    }
    for k > 0 {
      carry := 1
      for i := 0; i < length; i++ {
        value := k * digits[i] + carry
        digits[i] = value % 10
        carry = value / 10
      }
      for carry > 0 {
        digits[length] = carry % 10
        length += 1
        carry = carry / 10
      }
      k -= 1
    }
    for length > 0 {
      length -= 1
      digit := digits[length]
      out = fmt.Sprintf("%v%v", out, digit)
    }
  }
  return out
}`,
  rust: `fn leftsum(n: i64, lengthOnly: i64) -> String {
  let mut out = String::new();
  let mut k = n - 1;
  if lengthOnly == 1 {
    let mut lo = 1;
    let mut hi = 1;
    let mut shift = 0;
    while k > 0 {
      lo = lo * k;
      if shift == 0 {
        lo += 1;
      }
      hi = hi * k + 1;
      while hi >= 100000000000 {
        hi = (hi + 9) / 10;
        lo = lo / 10;
        shift += 1;
      }
      k -= 1;
    }
    while lo > 0 {
      lo = lo / 10;
      hi = hi / 10;
      shift += 1;
    }
    if hi == 0 {
      out = format!("{}{}", out, shift);
    } else {
      out.push_str("ambiguous");
    }
  } else {
    let mut digits = vec![0; (200) as usize];
    let mut length = 1;
    if n > 0 {
      digits[(0) as usize] = 1;
    }
    while k > 0 {
      let mut carry = 1;
      for i in 0..length {
        let value = k * digits[(i) as usize] + carry;
        digits[(i) as usize] = value % 10;
        carry = value / 10;
      }
      while carry > 0 {
        digits[(length) as usize] = carry % 10;
        length += 1;
        carry = carry / 10;
      }
      k -= 1;
    }
    while length > 0 {
      length -= 1;
      let digit = digits[(length) as usize];
      out = format!("{}{}", out, digit);
    }
  }
  return out;
}`,
};
export const leftSums = [task];
