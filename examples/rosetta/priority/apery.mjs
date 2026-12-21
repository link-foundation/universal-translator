// Check the three finite sums independently with the original factorials.
// At 160 places the total truncation error is under 1000 units. Check
// that even that error cannot change the hundredth fractional digit.
const factorial = [1n];
for (let i = 1n; i <= 316n; i++) {
  factorial.push(factorial.at(-1) * i);
}
function finiteSum([method, terms]) {
  const scale = 10n ** 160n;
  let sum = 0n;
  for (let i = 0; i < terms; i++) {
    const n = BigInt(i + 1);
    const k = BigInt(i);
    const sign = i % 2 === 0 ? 1n : -1n;
    if (method === 1) {
      sum += scale / n ** 3n;
    } else if (method === 2) {
      sum +=
        (sign * scale * 5n * factorial[n] ** 2n) /
        (2n * factorial[2n * n] * n ** 3n);
    } else {
      const polynomial =
        126392n * k ** 5n +
        412708n * k ** 4n +
        531578n * k ** 3n +
        336367n * k ** 2n +
        104000n * k +
        12463n;
      const top = factorial[2n * k + 1n] * factorial[2n * k] * factorial[k];
      const bottom =
        24n * factorial[3n * k + 2n] * factorial[4n * k + 3n] ** 3n;
      sum += (sign * scale * polynomial * top ** 3n) / bottom;
    }
  }
  const trim = 10n ** 60n;
  if ((sum - 1000n) / trim !== (sum + 1000n) / trim) {
    throw new Error('Insufficient guard digits');
  }
  const digits = String(sum / trim);
  return `${digits.slice(0, -100)}.${digits.slice(-100)}`;
}

const inputs = [
  [1, 1000],
  [2, 158],
  [3, 20],
  [1, 3],
  [2, 2],
  [3, 2],
];
// Use 128 fractional places. Fold alternating sums from the last term
// backwards, multiplying by the ratio of adjacent factorial weights.
// At k=0 the Wedeniwski weight is 1/(24*2*6³).
export const apery = {
  pageid: 18450,
  revision: 417118,
  name: 'apery',
  inputs,
  expected: inputs.map(finiteSum),
  javascript: `function apery(method, terms) {
    const sum = new Array(152).fill(0);
    const coefficients = [126392,412708,531578,336367,104000,12463];
    let remaining = terms;
    while (remaining > 0) {
        let k = remaining;
        const part = new Array(152).fill(0);
        if (method === 3) {
            k--;
            for (const coefficient of coefficients) {
                let addend = coefficient;
                let pos = 23;
                while (pos >= 0) {
                    const product = part[pos] * k + addend;
                    part[pos] = product % 10;
                    addend = Math.trunc(product / 10);
                    pos--;
                }
            }
        } else {
            part[23] = 1;
            if (method === 2) {
                part[23] = 2;
                part[24] = 5;
            }
            for (let pass = 0; pass < 3; pass++) {
                let rest = 0;
                for (let d = 0; d < 152; d++) {
                    const dividend = 10 * rest + part[d];
                    part[d] = Math.trunc(dividend / k);
                    rest = dividend % k;
                }
            }
        }
        let carry = 0;
        let i = 151;
        while (i >= 0) {
            let digit = part[i] + carry + 10;
            if (method === 1) digit += sum[i];
            else digit -= sum[i];
            sum[i] = digit % 10;
            carry = Math.trunc(digit / 10) - 1;
            i--;
        }
        let repeats = 0;
        if (method === 2) repeats = 1;
        if (method === 3) repeats = 3;
        for (let j = 0; j < repeats; j++) {
            let multiplier = k;
            let divisor = 4*k-2;
            let extra = 1;
            if (method === 3) {
                if (k === 0) {
                    multiplier = 1;
                    divisor = 6;
                    if (j === 0) extra = 48;
                } else {
                    multiplier = k*(2*k-1)*(2*k)*(2*k)*(2*k+1);
                    divisor = 4*k*(4*k+1)*(4*k+2)*(4*k+3);
                    extra = 3*k+j;
                }
            }
            let high = 0;
            let index = 151;
            while (index >= 0) {
                const value = sum[index]*multiplier + high;
                sum[index] = value % 10;
                high = Math.trunc(value / 10);
                index--;
            }
            let remainder = 0;
            let residue = 0;
            for (let column = 0; column < 152; column++) {
                const a = remainder*10 + sum[column];
                remainder = a % divisor;
                const b = residue*10 + Math.trunc(a / divisor);
                residue = b % extra;
                sum[column] = Math.trunc(b / extra);
            }
        }
        remaining--;
    }
    let out = "";
    for (let p = 23; p < 124; p++) {
        if (p === 24) out = \`\${out}.\`;
        const figure = sum[p];
        out = \`\${out}\${figure}\`;
    }
    return out;
}`,
  python: `def apery(method, terms):
    total = [0] * 152
    polynomial = [126392, 412708, 531578, 336367, 104000, 12463]
    for offset in range(terms):
        n = terms - offset
        digits = [0] * 152
        factors = 0
        if method == 3:
            n -= 1
            factors = 3
            for coefficient in polynomial:
                head = coefficient
                for shift in range(24):
                    slot = 23 - shift
                    product = digits[slot] * n + head
                    head = product // 10
                    digits[slot] = product % 10
        else:
            digits[23] = 1
            if method == 2:
                digits[23] = 5
                factors = 1
            for division in range(3 + factors):
                denominator = n
                if division == 3:
                    denominator = 2
                rest = 0
                for pos in range(152):
                    numerator = 10 * rest + digits[pos]
                    digits[pos] = numerator // denominator
                    rest = numerator % denominator
        adjustment = 0
        for distance in range(152):
            i = 151 - distance
            value = digits[i] + adjustment + 10
            if method == 1:
                value += total[i]
            else:
                value -= total[i]
            adjustment = value // 10 - 1
            total[i] = value % 10
        for step in range(factors):
            top = n
            bottom = 4 * n - 2
            tail = 1
            if method == 3:
                if n > 0:
                    twice = 2 * n
                    top = n * twice * twice * (twice - 1) * (twice + 1)
                    base = 4 * n
                    bottom = base * (base + 1) * (base + 2) * (base + 3)
                    tail = 3 * n + step
                else:
                    top = 1
                    bottom = 6
                    if step == 0:
                        tail = 24
                    if step == 1:
                        tail = 2
            carry = 0
            j = 151
            while j >= 0:
                scaled = total[j] * top + carry
                total[j] = scaled % 10
                carry = scaled // 10
                j -= 1
            divisors = [bottom, tail]
            for divisor in divisors:
                remainder = 0
                for index in range(152):
                    dividend = 10 * remainder + total[index]
                    remainder = dividend % divisor
                    total[index] = dividend // divisor
    result = ""
    for col in range(23, 124):
        digit = total[col]
        result = f"{result}{digit}"
        if col == 23:
            result = f"{result}."
    return result`,
  go: `func apery(method int, terms int) string {
    acc := make([]int, 152)
    coefficients := []int{126392,412708,531578,336367,104000,12463}
    for remaining := terms; remaining > 0; remaining-- {
        k := remaining
        row := make([]int, 152)
        times := 0
        if method == 3 {
            times = 3
            k--
            for _, c := range coefficients {
                add := c
                for pos := 23; pos >= 0; pos-- {
                    v := add + k*row[pos]
                    row[pos] = v%10
                    add = v/10
                }
            }
        } else {
            row[23] = 1
            if method == 2 {
                times = 1
                row[23] = 2
                row[24] = 5
            }
            for step := 0; step < 3; step++ {
                residue := 0
                for slot := 0; slot < 152; slot++ {
                    value := 10*residue + row[slot]
                    row[slot] = value/k
                    residue = value%k
                }
            }
        }
        carry := 0
        for i := 151; i >= 0; i-- {
            digit := 10+row[i]+carry
            if method == 1 {
                digit += acc[i]
            } else {
                digit -= acc[i]
            }
            acc[i] = digit%10
            carry = digit/10 - 1
        }
        for j := 0; j < times; j++ {
            factor := k
            divisor := 4*k-2
            extra := 1
            if method == 3 {
                if k == 0 {
                    factor = 1
                    divisor = 6
                    if j == 2 {
                        extra = 48
                    }
                } else {
                    factor = k*(2*k)*(2*k)*(4*k*k-1)
                    divisor = (4*k)*(4*k+1)*(4*k+2)*(4*k+3)
                    extra = 3*k+j
                }
            }
            high := 0
            for index := 151; index >= 0; index-- {
                product := factor*acc[index]+high
                acc[index] = product%10
                high = product/10
            }
            hi := 0
            lo := 0
            for r := 0; r < 152; r++ {
                a := 10*hi+acc[r]
                hi = a%extra
                b := 10*lo+a/extra
                lo = b%divisor
                acc[r] = b/divisor
            }
        }
    }
    whole := acc[23]
    text := fmt.Sprintf("%d.", whole)
    for col := 24; col < 124; col++ {
        figure := acc[col]
        text = fmt.Sprintf("%s%d", text, figure)
    }
    return text
}`,
  rust: `fn apery(method: i64, terms: i64) -> String {
    let mut total = vec![0; 152];
    let polynomial = vec![126392,412708,531578,336367,104000,12463];
    let mut count = terms;
    while count > 0 {
        let mut n = count;
        let mut term = vec![0; 152];
        let mut powers = 0;
        if method == 3 {
            n -= 1;
            powers = 3;
            for coefficient in polynomial.iter().copied() {
                let mut increment = coefficient;
                let mut p = 23;
                while p >= 0 {
                    let product = n * term[p as usize] + increment;
                    increment = product / 10;
                    term[p as usize] = product % 10;
                    p -= 1;
                }
            }
        } else {
            term[23] = 1;
            if method == 2 {
                powers = 1;
                term[23] = 5;
            }
            for round in 0..3+powers {
                let mut denominator = n;
                if round == 3 {
                    denominator = 2;
                }
                let mut rest = 0;
                for d in 0..152 {
                    let v = term[d as usize] + 10 * rest;
                    term[d as usize] = v / denominator;
                    rest = v % denominator;
                }
            }
        }
        let mut correction = 0;
        let mut sign = -1;
        if method == 1 {
            sign = 1;
        }
        for offset in 0..152 {
            let pos = 151 - offset;
            let digit = 10 + term[pos as usize] + sign * total[pos as usize] + correction;
            total[pos as usize] = digit % 10;
            correction = digit / 10 - 1;
        }
        for step in 0..powers {
            let mut multiplier = n;
            let mut divisor = 4*n-2;
            let mut extra = 1;
            if method == 3 {
                if n > 0 {
                    let u = 2*n;
                    let v = 4*n;
                    multiplier = n*u*u*(u-1)*(u+1);
                    divisor = v*(v+1)*(v+2)*(v+3);
                    extra = 3*n+step;
                } else {
                    multiplier = 1;
                    divisor = 6;
                    if step == 1 {
                        extra = 48;
                    }
                }
            }
            let mut carry = 0;
            let mut i = 151;
            while i >= 0 {
                let combined = carry + multiplier * total[i as usize];
                total[i as usize] = combined % 10;
                carry = combined / 10;
                i -= 1;
            }
            let mut a = 0;
            let mut b = 0;
            for j in 0..152 {
                let x = 10*a + total[j as usize];
                let y = 10*b + x/divisor;
                a = x%divisor;
                b = y%extra;
                total[j as usize] = y/extra;
            }
        }
        count -= 1;
    }
    let mut out = String::new();
    for index in 23..124 {
        let figure = total[index as usize];
        if index == 24 {
            out = format!("{}.", out);
        }
        out = format!("{}{}", out, figure);
    }
    return out;
}`,
};
