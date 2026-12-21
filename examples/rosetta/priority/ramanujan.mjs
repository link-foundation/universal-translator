// An independent fixed-point oracle. Use Machin's identity, Newton's
// method for sqrt(x), and (1 + t / 2^m)^(2^m) for exp(t). Check
// convergence at two different scales and step counts.
function reference(x, steps) {
  const scale = 10n ** BigInt(steps / 2);
  function angle(inv) {
    let result = 0n;
    let power = scale / inv;
    for (let k = 1n; power; k += 2n) {
      result += power / k;
      power /= -(inv * inv);
    }
    return result;
  }
  const pi = 16n * angle(5n) - 4n * angle(239n);
  const target = BigInt(x) * scale * scale;
  let root = target;
  for (;;) {
    const next = (root + target / root) / 2n;
    if (next >= root) {
      break;
    }
    root = next;
  }
  let value = scale + (pi * root) / (scale * 2n ** BigInt(steps));
  for (let k = 0; k < steps; k++) {
    value = (value * value) / scale;
  }
  const text = String((value * 10n ** 36n) / scale);
  return `${text.slice(0, -36)}.${text.slice(-36)}`;
}

const inputs = [[19], [43], [67], [163]];

// In the four programs b = ceil(sqrt(x)), u = 1 - x / b^2.
// Compute pi / sqrt(1-u) from its binomial series, then multiply by
// x/b to obtain pi*sqrt(x). Since u <= 0.24 the tail after 160
// terms is below 10^-98. Fold the exponential series from k=256.
// Keep 72 fractional places in base 1000 and show 36 of them.
const pi = [
  406, 816, 307, 592, 944, 974, 820, 105, 375, 399, 169, 197, 884, 502, 279,
  383, 643, 462, 238, 793, 589, 653, 592, 141, 3, 0, 0, 0, 0, 0, 0, 0,
].join(', ');

export const ramanujan = {
  pageid: 12337,
  revision: 417572,
  inputs,
  expected: inputs.map(([x]) => {
    const result = reference(x, 300);
    if (reference(x, 360) !== result) {
      throw new Error(`Failed to establish 36 decimal places for x=${x}`);
    }
    return result;
  }),
  name: 'heegner',
  javascript: `function heegner(x) {
    const pi = [${pi}];
    let b = 1;
    while (b*b < x) b++;
    const t = new Array(32).fill(0);
    for (let start = 0; start < 32; start++) t[start] = pi[start];
    let k = 160;
    while (k >= 0) {
        let factor = (2*k-1)*(b*b-x);
        let divisor = 2*k*b*b;
        if (k === 0) {
            factor = x;
            divisor = b;
        }
        let carry = 0;
        for (let i = 0; i < 32; i++) {
            const current = t[i]*factor + carry;
            t[i] = current % 1000;
            carry = Math.floor(current / 1000);
        }
        let remainder = 0;
        let j = 31;
        while (j >= 0) {
            const v = remainder*1000 + t[j];
            t[j] = Math.floor(v / divisor);
            remainder = v % divisor;
            j--;
        }
        if (k > 0) {
            let high = 0;
            for (let p = 0; p < 32; p++) {
                const limb = t[p] + pi[p] + high;
                t[p] = limb % 1000;
                high = Math.floor(limb / 1000);
            }
        }
        k--;
    }
    const value = new Array(32).fill(0);
    value[24] = 1;
    let degree = 256;
    while (degree > 0) {
        const product = new Array(64).fill(0);
        for (let a = 0; a < 32; a++) {
            for (let c = 0; c < 32; c++) product[a+c] += t[a]*value[c];
        }
        for (let m = 0; m < 63; m++) {
            product[m+1] += Math.floor(product[m] / 1000);
            product[m] = product[m] % 1000;
        }
        let rest = 0;
        let column = 31;
        while (column >= 0) {
            const part = rest*1000 + product[column+24];
            value[column] = Math.floor(part / degree);
            rest = part % degree;
            column--;
        }
        value[24] += 1;
        for (let h = 24; h < 31; h++) {
            value[h+1] += Math.floor(value[h] / 1000);
            value[h] = value[h] % 1000;
        }
        degree--;
    }
    let text = "";
    let index = 31;
    while (index >= 12) {
        if (index === 23) text += ".";
        let unit = 100;
        while (unit > 0) {
            const figure = Math.floor(value[index] / unit) % 10;
            if (text !== "" || figure > 0) text = \`\${text}\${figure}\`;
            unit = Math.floor(unit / 10);
        }
        index--;
    }
    return text;
}`,
  python: `def heegner(x):
    pi = [${pi}]
    ceiling = 1
    while ceiling * ceiling < x:
        ceiling += 1
    angle = [0] * 32
    for step in range(161):
        n = 160 - step
        mult = (ceiling * ceiling - x) * (2 * n - 1)
        div = 2 * n * ceiling * ceiling
        if n == 0:
            mult = x
            div = ceiling
        head = 0
        for i in range(32):
            a = (pi[i] + angle[i]) * mult + head
            head = a // 1000
            angle[i] = a % 1000
        rem = 0
        for d in range(32):
            pos = 31 - d
            v = rem * 1000 + angle[pos]
            angle[pos] = v // div
            rem = v % div
    total = [0] * 32
    total[24] = 1
    for offset in range(256):
        order = 256 - offset
        terms = [0] * 64
        for p in range(32):
            for q in range(32):
                terms[p + q] += total[p] * angle[q]
        terms[48] += order
        for col in range(63):
            terms[col + 1] += terms[col] // 1000
            terms[col] = terms[col] % 1000
        carry = 0
        for k in range(32):
            j = 31 - k
            part = 1000 * carry + terms[j + 24]
            total[j] = part // order
            carry = part % order
    out = ""
    for distance in range(20):
        index = 31 - distance
        if index == 23:
            out += "."
        limb = total[index]
        if out != "":
            if limb < 100:
                out += "0"
            if limb < 10:
                out += "0"
        if out != "" or limb > 0:
            out = f"{out}{limb}"
    return out`,
  go: `func heegner(x int) string {
    pi := []int{${pi}}
    base := 1
    for base*base < x {
        base++
    }
    t := make([]int, 32)
    n := 160
    for n >= 0 {
        numerator := (2*n-1)*(base*base-x)
        denominator := 2*n*base*base
        if n == 0 {
            numerator = x
            denominator = base
        }
        carry := 0
        for i := 0; i < 32; i++ {
            u := numerator*(pi[i]+t[i])+carry
            t[i] = u%1000
            carry = u/1000
        }
        rest := 0
        j := 31
        for j >= 0 {
            v := 1000*rest+t[j]
            t[j] = v/denominator
            rest = v%denominator
            j--
        }
        n--
    }
    value := make([]int, 32)
    value[24] = 1
    order := 256
    for order > 0 {
        work := make([]int, 64)
        work[48] = order
        for row := 0; row < 32; row++ {
            high := 0
            for col := 0; col < 32; col++ {
                term := t[row]*value[col] + work[row+col] + high
                work[row+col] = term%1000
                high = term/1000
            }
            work[row+32] += high
        }
        remain := 0
        for step := 0; step < 32; step++ {
            slot := 31-step
            current := work[slot+24]+remain*1000
            value[slot] = current/order
            remain = current%order
        }
        order--
    }
    out := ""
    pos := 31
    for pos >= 12 {
        if pos == 23 {
            out += "."
        }
        divisor := 100
        for divisor > 0 {
            digit := value[pos]/divisor%10
            if digit > 0 || out != "" {
                out = fmt.Sprintf("%s%d", out, digit)
            }
            divisor = divisor/10
        }
        pos--
    }
    return out
}`,
  rust: `fn heegner(x: i64) -> String {
    let pi = vec![${pi}];
    let mut b = 1;
    while b * b < x {
        b += 1;
    }
    let mut argument = vec![0; 32];
    for step in 0..161 {
        let n = 160 - step;
        let mut top = (2 * n - 1) * (b * b - x);
        let mut bottom = 2 * n * b * b;
        if n == 0 {
            top = x;
            bottom = b;
        }
        let mut carry = 0;
        for i in 0..32 {
            let item = (argument[i as usize] + pi[i as usize]) * top + carry;
            argument[i as usize] = item % 1000;
            carry = item / 1000;
        }
        let mut tail = 0;
        for distance in 0..32 {
            let k = 31 - distance;
            let number = argument[k as usize] + tail * 1000;
            tail = number % bottom;
            argument[k as usize] = number / bottom;
        }
    }
    let mut sum = vec![0; 32];
    sum[24] = 1;
    let mut degree = 256;
    while degree > 0 {
        let mut product = vec![0; 64];
        for a in 0..32 {
            for c in 0..32 {
                product[(a+c) as usize] += sum[a as usize] * argument[c as usize];
            }
        }
        product[48] += degree;
        for p in 0..63 {
            let whole = product[p as usize] / 1000;
            product[(p+1) as usize] += whole;
            product[p as usize] = product[p as usize] % 1000;
        }
        let mut rest = 0;
        let mut j = 31;
        while j >= 0 {
            let amount = rest * 1000 + product[(j+24) as usize];
            sum[j as usize] = amount / degree;
            rest = amount % degree;
            j -= 1;
        }
        degree -= 1;
    }
    let mut out = String::new();
    for offset in 0..20 {
        let index = 31 - offset;
        if index == 23 {
            out.push_str(".");
        }
        let limb = sum[index as usize];
        if out != "" {
            if limb < 100 {
                out.push_str("0");
            }
            if limb < 10 {
                out.push_str("0");
            }
        }
        if limb > 0 || out != "" {
            out = format!("{}{}", out, limb);
        }
    }
    out
}`,
};
