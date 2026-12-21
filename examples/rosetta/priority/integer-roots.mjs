// Big-endian base 10,000 limbs for both arguments. The last parameter
// appends zero limbs to X so a long power of ten needs no large literal.
function limbs(value) {
  return String(value)
    .match(/\d{1,4}(?=(?:\d{4})*$)/gu)
    .map(Number);
}

const inputs = [
  [3, 8],
  [3, 9],
  [2, 2, 1000],
  [1, 0],
  [2, 0],
  [2, 1],
  [2, 99999999],
  [2, 100000000],
  [2, 100000001],
  [1, 1000100010001],
  [17, 2n ** 17n - 1n],
  [17, 2n ** 17n],
  [10n ** 60n, 123456],
  [10n ** 60n, 0],
  ...[-1n, 0n, 1n].map((delta) => [5, 9876543210123456789n ** 5n + delta]),
].map(([n, x, zeros = 0]) => [limbs(n), limbs(x), zeros]);

function expected([degree, digits, zeros]) {
  const number = (parts) => parts.reduce((v, d) => v * 10000n + BigInt(d), 0n);
  const x = number(digits) * 10000n ** BigInt(zeros);
  const n = number(degree);
  if (x === 0n || n >= BigInt(x.toString(2).length)) {
    return x === 0n ? '0' : '1';
  }
  let lower = 1n;
  let upper = 2n;
  while (upper ** n <= x) {
    lower = upper;
    upper *= 2n;
  }
  while (upper - lower > 1n) {
    const mid = (lower + upper) / 2n;
    if (mid ** n <= x) {
      lower = mid;
    } else {
      upper = mid;
    }
  }
  return String(lower);
}

// Choose each limb from the most significant end. An exponent above
// 14 * length forces the root of any positive input to be one. For
// square roots keep the last square and try s + 2*r*d + d*d instead
// of recomputing (r + d)^2 every time. For other powers multiply in
// place from high to low so unread limbs are never overwritten.
export const integerRoots = {
  pageid: 11266,
  revision: 420838,
  name: 'integer_root',
  inputs,
  expected: inputs.map(expected),
  javascript: `function integer_root(degree, digits, zeros) {
    const size = digits.length + zeros;
    let nonzero = 0;
    for (const digit of digits) {
        if (digit > 0) nonzero = 1;
    }
    if (nonzero === 0) return "0";
    let n = 0;
    for (const part of degree) {
        n = n * 10000 + part;
        if (n > 14 * size) return "1";
    }
    const width = Math.floor((size + n - 1) / n);
    const capacity = width * n + 1;
    const target = new Array(capacity).fill(0);
    for (let i = 0; i < digits.length; i++) {
        target[size-1-i] = digits[i];
    }
    const root = new Array(width).fill(0);
    const square = new Array(capacity).fill(0);
    const trial = new Array(capacity).fill(0);
    let place = width;
    while (place > 0) {
        place--;
        let step = 8192;
        while (step > 0) {
            if (root[place] + step < 10000) {
                if (n === 2) {
                    let carry = step * step;
                    for (let j = place; j < width; j++) {
                        const t = square[j+place] + 2 * step * root[j] + carry;
                        trial[j+place] = t % 10000;
                        carry = Math.floor(t / 10000);
                    }
                    for (let k = width + place; k < capacity; k++) {
                        const v = square[k] + carry;
                        trial[k] = v % 10000;
                        carry = Math.floor(v / 10000);
                    }
                } else {
                    root[place] += step;
                    for (let a = 0; a < capacity; a++) trial[a] = 0;
                    trial[0] = 1;
                    for (let pass = 0; pass < n; pass++) {
                        let index = width * pass;
                        while (index >= 0) {
                            const factor = trial[index];
                            trial[index] = 0;
                            let high = 0;
                            for (let b = place; b < width; b++) {
                                const p = trial[index+b] + factor * root[b] + high;
                                trial[index+b] = p % 10000;
                                high = Math.floor(p / 10000);
                            }
                            let next = index + width;
                            while (high > 0) {
                                const amount = trial[next] + high;
                                trial[next] = amount % 10000;
                                high = Math.floor(amount / 10000);
                                next++;
                            }
                            index--;
                        }
                    }
                    root[place] -= step;
                }
                let pos = capacity - 1;
                while (pos > 0 && trial[pos] === target[pos]) pos--;
                if (trial[pos] <= target[pos]) {
                    root[place] += step;
                    if (n === 2) {
                        for (let q = place * 2; q < capacity; q++) square[q] = trial[q];
                    }
                }
            }
            step = Math.floor(step / 2);
        }
    }
    let out = "";
    let chunk = width;
    while (chunk > 0) {
        chunk--;
        let divisor = 1000;
        while (divisor > 0) {
            const figure = Math.floor(root[chunk] / divisor) % 10;
            if (figure > 0 || out !== "") out = \`\${out}\${figure}\`;
            divisor = Math.floor(divisor / 10);
        }
    }
    return out;
}`,
  python: `def integer_root(degree, digits, zeros):
    length = len(digits) + zeros
    highest = 0
    for part in digits:
        if part > highest:
            highest = part
    if highest == 0:
        return "0"
    n = 0
    for limb in degree:
        n = n * 10000 + limb
        if n > 14 * length:
            return "1"
    count = (length - 1) // n + 1
    space = n * count + 1
    remaining = [0] * space
    for i in range(len(digits)):
        remaining[length - i - 1] = digits[i]
    root = [0] * count
    for offset in range(count):
        place = count - offset - 1
        left = 0
        right = 10000
        while right - left > 1:
            candidate = (left + right) // 2
            root[place] = candidate
            if n == 2:
                borrow = candidate * candidate
                for j in range(place * 2, space):
                    cell = 400000000 + remaining[j] - borrow
                    if j > place * 2 and j < place + count:
                        cell -= 2 * candidate * root[j - place]
                    borrow = 40000 - cell // 10000
                if borrow == 0:
                    left = candidate
                else:
                    right = candidate
            else:
                power = [0] * space
                power[0] = 1
                for exponent in range(n):
                    result = [0] * space
                    for a in range(count * exponent + 1):
                        carry = 0
                        for b in range(place, count):
                            total = result[a + b] + power[a] * root[b] + carry
                            result[a + b] = total % 10000
                            carry = total // 10000
                        result[a + count] = carry
                    for t in range(space):
                        power[t] = result[t]
                pos = space - 1
                while pos > 0 and power[pos] == remaining[pos]:
                    pos -= 1
                if power[pos] > remaining[pos]:
                    right = candidate
                else:
                    left = candidate
        root[place] = left
        if n == 2:
            debt = left * left
            for p in range(place * 2, space):
                value = 400000000 + remaining[p] - debt
                if p > place * 2 and p < place + count:
                    value -= 2 * left * root[p - place]
                remaining[p] = value % 10000
                debt = 40000 - value // 10000
    text = ""
    for distance in range(count):
        item = root[count - distance - 1]
        if text != "":
            if item < 1000:
                text += "0"
            if item < 100:
                text += "0"
            if item < 10:
                text += "0"
        if item > 0 or text != "":
            text = f"{text}{item}"
    return text`,
  go: `func integer_root(degree []int, digits []int, zeros int) string {
    size := len(digits) + zeros
    found := 0
    for _, part := range digits {
        if part != 0 {
            found = 1
        }
    }
    if found == 0 {
        return "0"
    }
    n := 0
    for _, piece := range degree {
        n = n*10000 + piece
        if n > 14*size {
            return "1"
        }
    }
    width := (size+n-1)/n
    length := n*width + 1
    x := make([]int, length)
    for i := 0; i < len(digits); i++ {
        x[size-i-1] = digits[i]
    }
    root := make([]int, width)
    saved := make([]int, length)
    trial := make([]int, length)
    result := ""
    place := width
    for place > 0 {
        place--
        bit := 8192
        for bit > 0 {
            if root[place]+bit < 10000 {
                if n == 2 {
                    carry := bit*bit
                    for k := place*2; k < length; k++ {
                        total := saved[k]+carry
                        if k < place+width {
                            total += 2*bit*root[k-place]
                        }
                        trial[k] = total%10000
                        carry = total/10000
                    }
                } else {
                    root[place] += bit
                    for j := 0; j < length; j++ {
                        trial[j] = 0
                    }
                    trial[0] = 1
                    for power := 0; power < n; power++ {
                        row := make([]int, length)
                        for a := 0; a < power*width+1; a++ {
                            high := 0
                            for b := place; b < width; b++ {
                                term := row[a+b]+trial[a]*root[b]+high
                                row[a+b] = term%10000
                                high = term/10000
                            }
                            row[a+width] = high
                        }
                        for column := 0; column < length; column++ {
                            trial[column] = row[column]
                        }
                    }
                    root[place] -= bit
                }
                index := length-1
                for index > 0 && x[index] == trial[index] {
                    index--
                }
                if x[index] >= trial[index] {
                    root[place] += bit
                    if n == 2 {
                        for h := 2*place; h < length; h++ {
                            saved[h] = trial[h]
                        }
                    }
                }
            }
            bit = bit/2
        }
        unit := 1000
        for unit > 0 {
            digit := root[place]/unit%10
            if result != "" || digit > 0 {
                result = fmt.Sprintf("%s%d", result, digit)
            }
            unit = unit/10
        }
    }
    return result
}`,
  rust: `fn integer_root(degree: Vec<i64>, digits: Vec<i64>, zeros: i64) -> String {
    let count = digits.len() as i64;
    let size = count + zeros;
    let mut positive = 0;
    for i in 0..count {
        if digits[i as usize] != 0 {
            positive = 1;
        }
    }
    if positive == 0 {
        return String::from("0");
    }
    let mut n = 0;
    for limb in degree {
        n = n * 10000 + limb;
        if n > 14 * size {
            return String::from("1");
        }
    }
    let width = (size + n - 1) / n;
    let length = width * n + 1;
    let mut x = vec![0; length as usize];
    for j in 0..count {
        x[(size - j - 1) as usize] = digits[j as usize];
    }
    let mut root = vec![0; width as usize];
    let mut out = String::new();
    for offset in 0..width {
        let place = width - offset - 1;
        let mut low = 0;
        let mut high = 10000;
        while low + 1 < high {
            let digit = (low + high) / 2;
            root[place as usize] = digit;
            if n == 2 {
                let mut borrow = digit * digit;
                for k in (2 * place)..length {
                    let mut cell = 400000000 + x[k as usize] - borrow;
                    if k > 2 * place && k < place + width {
                        cell -= 2 * digit * root[(k - place) as usize];
                    }
                    borrow = 40000 - cell / 10000;
                }
                if borrow > 0 {
                    high = digit;
                } else {
                    low = digit;
                }
            } else {
                let mut value = vec![0; length as usize];
                value[0] = 1;
                for pass in 0..n {
                    let mut row = vec![0; length as usize];
                    for a in 0..(pass * width + 1) {
                        let mut carry = 0;
                        for b in place..width {
                            let t = row[(a+b) as usize] + value[a as usize] * root[b as usize] + carry;
                            row[(a+b) as usize] = t % 10000;
                            carry = t / 10000;
                        }
                        row[(a+width) as usize] = carry;
                    }
                    for pos in 0..length {
                        value[pos as usize] = row[pos as usize];
                    }
                }
                let mut index = length - 1;
                while index > 0 && value[index as usize] == x[index as usize] {
                    index -= 1;
                }
                if value[index as usize] <= x[index as usize] {
                    low = digit;
                } else {
                    high = digit;
                }
            }
        }
        root[place as usize] = low;
        if n == 2 {
            let mut debt = low * low;
            for p in (place * 2)..length {
                let mut diff = 400000000 + x[p as usize] - debt;
                if p > 2 * place && p < place + width {
                    diff -= 2 * low * root[(p - place) as usize];
                }
                x[p as usize] = diff % 10000;
                debt = 40000 - diff / 10000;
            }
        }
        let mut scale = 1000;
        while scale > 0 {
            let figure = low / scale % 10;
            if figure != 0 || out != "" {
                out = format!("{}{}", out, figure);
            }
            scale = scale / 10;
        }
    }
    out
}`,
};
