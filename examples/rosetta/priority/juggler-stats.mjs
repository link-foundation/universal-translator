// For seeds 20–39, all states fit in exact integers but the cube
// at an odd step can exceed 64 bits. Form it in base 100 and apply
// longhand decimal square root. Check by binary search with BigInt.
function expected([seed]) {
  let n = BigInt(seed),
    peak = n,
    index = 0,
    steps = 0;
  while (n > 1n) {
    const target = n % 2n ? n ** 3n : n;
    let lo = 1n,
      hi = target + 1n;
    while (lo + 1n < hi) {
      const mid = (lo + hi) / 2n;
      if (mid * mid <= target) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    n = lo;
    steps++;
    if (n > peak) {
      peak = n;
      index = steps;
    }
  }
  return [steps, peak, index].join(' ');
}
const inputs = Array.from({ length: 20 }, (_, i) => [i + 20]);
const task = {
  pageid: 13808,
  revision: 419077,
  inputs,
  expected: inputs.map(expected),
  name: `juggler`,
  javascript: `function juggler(seed) {
  let out = "";
  let n = seed;
  let peak = n;
  let index = 0;
  let steps = 0;
  const pairs = new Array(16).fill(0);
  while (n > 1) {
    let rest = n;
    let length = 0;
    while (rest > 0) {
      pairs[length] = rest % 100;
      length += 1;
      rest = Math.floor(rest / 100);
    }
    if (n % 2 === 1) {
      let times = 2;
      while (times > 0) {
        let carry = 0;
        for (let k = 0; k < length; k++) {
          const total = pairs[k] * n + carry;
          pairs[k] = total % 100;
          carry = Math.floor(total / 100);
        }
        while (carry > 0) {
          pairs[length] = carry % 100;
          length += 1;
          carry = Math.floor(carry / 100);
        }
        times -= 1;
      }
    }
    let root = 0;
    let remainder = 0;
    while (length > 0) {
      length -= 1;
      remainder = remainder * 100 + pairs[length];
      let digit = 9;
      while ((20 * root + digit) * digit > remainder) {
        digit -= 1;
      }
      remainder -= (20 * root + digit) * digit;
      root = root * 10 + digit;
    }
    n = root;
    steps += 1;
    if (n > peak) {
      peak = n;
      index = steps;
    }
  }
  out = \`\${out}\${steps}\`;
  out += " ";
  out = \`\${out}\${peak}\`;
  out += " ";
  out = \`\${out}\${index}\`;
  return out;
}`,
  python: `def juggler(seed):
    out = ""
    n = seed
    peak = n
    index = 0
    steps = 0
    pairs = [0] * (16)
    while n > 1:
        rest = n
        length = 0
        while rest > 0:
            pairs[length] = rest % 100
            length += 1
            rest = rest // 100
        if n % 2 == 1:
            times = 2
            while times > 0:
                carry = 0
                for k in range(0, length):
                    total = pairs[k] * n + carry
                    pairs[k] = total % 100
                    carry = total // 100
                while carry > 0:
                    pairs[length] = carry % 100
                    length += 1
                    carry = carry // 100
                times -= 1
        root = 0
        remainder = 0
        while length > 0:
            length -= 1
            remainder = remainder * 100 + pairs[length]
            digit = 9
            while (20 * root + digit) * digit > remainder:
                digit -= 1
            remainder -= (20 * root + digit) * digit
            root = root * 10 + digit
        n = root
        steps += 1
        if n > peak:
            peak = n
            index = steps
    out = f"{out}{steps}"
    out += " "
    out = f"{out}{peak}"
    out += " "
    out = f"{out}{index}"
    return out`,
  go: `func juggler(seed int) string {
  out := ""
  n := seed
  peak := n
  index := 0
  steps := 0
  pairs := make([]int, 16)
  for n > 1 {
    rest := n
    length := 0
    for rest > 0 {
      pairs[length] = rest % 100
      length += 1
      rest = rest / 100
    }
    if n % 2 == 1 {
      times := 2
      for times > 0 {
        carry := 0
        for k := 0; k < length; k++ {
          total := pairs[k] * n + carry
          pairs[k] = total % 100
          carry = total / 100
        }
        for carry > 0 {
          pairs[length] = carry % 100
          length += 1
          carry = carry / 100
        }
        times -= 1
      }
    }
    root := 0
    remainder := 0
    for length > 0 {
      length -= 1
      remainder = remainder * 100 + pairs[length]
      digit := 9
      for (20 * root + digit) * digit > remainder {
        digit -= 1
      }
      remainder -= (20 * root + digit) * digit
      root = root * 10 + digit
    }
    n = root
    steps += 1
    if n > peak {
      peak = n
      index = steps
    }
  }
  out = fmt.Sprintf("%v%v", out, steps)
  out += " "
  out = fmt.Sprintf("%v%v", out, peak)
  out += " "
  out = fmt.Sprintf("%v%v", out, index)
  return out
}`,
  rust: `fn juggler(seed: i64) -> String {
  let mut out = String::new();
  let mut n = seed;
  let mut peak = n;
  let mut index = 0;
  let mut steps = 0;
  let mut pairs = vec![0; (16) as usize];
  while n > 1 {
    let mut rest = n;
    let mut length = 0;
    while rest > 0 {
      pairs[(length) as usize] = rest % 100;
      length += 1;
      rest = rest / 100;
    }
    if n % 2 == 1 {
      let mut times = 2;
      while times > 0 {
        let mut carry = 0;
        for k in 0..length {
          let total = pairs[(k) as usize] * n + carry;
          pairs[(k) as usize] = total % 100;
          carry = total / 100;
        }
        while carry > 0 {
          pairs[(length) as usize] = carry % 100;
          length += 1;
          carry = carry / 100;
        }
        times -= 1;
      }
    }
    let mut root = 0;
    let mut remainder = 0;
    while length > 0 {
      length -= 1;
      remainder = remainder * 100 + pairs[(length) as usize];
      let mut digit = 9;
      while (20 * root + digit) * digit > remainder {
        digit -= 1;
      }
      remainder -= (20 * root + digit) * digit;
      root = root * 10 + digit;
    }
    n = root;
    steps += 1;
    if n > peak {
      peak = n;
      index = steps;
    }
  }
  out = format!("{}{}", out, steps);
  out.push_str(" ");
  out = format!("{}{}", out, peak);
  out.push_str(" ");
  out = format!("{}{}", out, index);
  return out;
}`,
};
export const jugglerStats = [task];
