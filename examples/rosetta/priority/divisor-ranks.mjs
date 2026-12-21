// For n <= 15 at most three distinct primes can appear. A prime
// beyond the first n+3 would have at least n smaller unused substitutes,
// ruling that product out. Enumerate all permitted exponent vectors.
const primes = [];
for (let p = 2; primes.length < 18; p++) {
  if (primes.every((q) => p % q !== 0)) {
    primes.push(p);
  }
}
function term(n) {
  const values = [];
  function visit(start, left, value) {
    if (left === 1) {
      values.push(value);
      return;
    }
    for (let i = start; i < n + 3; i++) {
      for (let factor = 2; factor <= left; factor++) {
        if (left % factor === 0) {
          visit(
            i + 1,
            left / factor,
            value * BigInt(primes[i]) ** BigInt(factor - 1)
          );
        }
      }
    }
  }
  visit(0, n, 1n);
  const result = values.sort((a, b) => (a < b ? -1 : Number(a > b)))[n - 1];
  if (
    !result ||
    String(result).length > 24 ||
    (!primes.includes(n) && result > 10000n)
  ) {
    throw new Error('Divisor table too short');
  }
  return result;
}
const inputs = [[1], [6], [15]];
const terms = Array.from({ length: 15 }, (_, i) => term(i + 1));
// Use a divisor sieve except at prime n, where the only possible
// numbers are p^(n-1). Generate the latter in decimal to avoid overflow.
const task = {
  pageid: 12316,
  revision: 417611,
  inputs,
  expected: inputs.map(([n]) => terms.slice(0, n).join(' ')),
  name: `divisor_ranks`,
  javascript: `function divisor_ranks(limit) {
  let out = "";
  const counts = new Array(10001).fill(0);
  const digits = new Array(24).fill(0);
  for (let i = 1; i < 10001; i++) {
    let k = i;
    while (k <= 10000) {
      counts[k] += 1;
      k += i;
    }
  }
  for (let n = 1; n < limit + 1; n++) {
    if (n > 1) {
      out += " ";
    }
    let goal = n;
    if (counts[n] === 2) {
      goal = 2;
    }
    let rank = 0;
    let value = 0;
    while (rank < n) {
      value += 1;
      if (counts[value] === goal) {
        rank += 1;
      }
    }
    if (goal === 2) {
      digits[0] = 1;
      let length = 1;
      let power = 1;
      while (power < n) {
        let carry = 0;
        for (let j = 0; j < length; j++) {
          const product = digits[j] * value + carry;
          digits[j] = product % 10;
          carry = Math.floor(product / 10);
        }
        while (carry > 0) {
          digits[length] = carry % 10;
          carry = Math.floor(carry / 10);
          length += 1;
        }
        power += 1;
      }
      while (length > 0) {
        length -= 1;
        out = \`\${out}\${digits[length]}\`;
      }
    } else {
      out = \`\${out}\${value}\`;
    }
  }
  return out;
}`,
  python: `def divisor_ranks(limit):
    out = ""
    counts = [0] * (10001)
    digits = [0] * (24)
    for i in range(1, 10001):
        k = i
        while k <= 10000:
            counts[k] += 1
            k += i
    for n in range(1, limit + 1):
        if n > 1:
            out += " "
        goal = n
        if counts[n] == 2:
            goal = 2
        rank = 0
        value = 0
        while rank < n:
            value += 1
            if counts[value] == goal:
                rank += 1
        if goal == 2:
            digits[0] = 1
            length = 1
            power = 1
            while power < n:
                carry = 0
                for j in range(0, length):
                    product = digits[j] * value + carry
                    digits[j] = product % 10
                    carry = product // 10
                while carry > 0:
                    digits[length] = carry % 10
                    carry = carry // 10
                    length += 1
                power += 1
            while length > 0:
                length -= 1
                out = f"{out}{digits[length]}"
        else:
            out = f"{out}{value}"
    return out`,
  go: `func divisor_ranks(limit int) string {
  out := ""
  counts := make([]int, 10001)
  digits := make([]int, 24)
  for i := 1; i < 10001; i++ {
    k := i
    for k <= 10000 {
      counts[k] += 1
      k += i
    }
  }
  for n := 1; n < limit + 1; n++ {
    if n > 1 {
      out += " "
    }
    goal := n
    if counts[n] == 2 {
      goal = 2
    }
    rank := 0
    value := 0
    for rank < n {
      value += 1
      if counts[value] == goal {
        rank += 1
      }
    }
    if goal == 2 {
      digits[0] = 1
      length := 1
      power := 1
      for power < n {
        carry := 0
        for j := 0; j < length; j++ {
          product := digits[j] * value + carry
          digits[j] = product % 10
          carry = product / 10
        }
        for carry > 0 {
          digits[length] = carry % 10
          carry = carry / 10
          length += 1
        }
        power += 1
      }
      for length > 0 {
        length -= 1
        out = fmt.Sprintf("%v%v", out, digits[length])
      }
    } else {
      out = fmt.Sprintf("%v%v", out, value)
    }
  }
  return out
}`,
  rust: `fn divisor_ranks(limit: i64) -> String {
  let mut out = String::new();
  let mut counts = vec![0; (10001) as usize];
  let mut digits = vec![0; (24) as usize];
  for i in 1..10001 {
    let mut k = i;
    while k <= 10000 {
      counts[(k) as usize] += 1;
      k += i;
    }
  }
  for n in 1..limit + 1 {
    if n > 1 {
      out.push_str(" ");
    }
    let mut goal = n;
    if counts[(n) as usize] == 2 {
      goal = 2;
    }
    let mut rank = 0;
    let mut value = 0;
    while rank < n {
      value += 1;
      if counts[(value) as usize] == goal {
        rank += 1;
      }
    }
    if goal == 2 {
      digits[(0) as usize] = 1;
      let mut length = 1;
      let mut power = 1;
      while power < n {
        let mut carry = 0;
        for j in 0..length {
          let product = digits[(j) as usize] * value + carry;
          digits[(j) as usize] = product % 10;
          carry = product / 10;
        }
        while carry > 0 {
          digits[(length) as usize] = carry % 10;
          carry = carry / 10;
          length += 1;
        }
        power += 1;
      }
      while length > 0 {
        length -= 1;
        out = format!("{}{}", out, digits[(length) as usize]);
      }
    } else {
      out = format!("{}{}", out, value);
    }
  }
  return out;
}`,
};
export const divisorRanks = [task];
