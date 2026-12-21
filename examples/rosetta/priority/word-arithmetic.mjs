// Unsigned 64-bit words are four little-endian digits in base 65536.
// All intermediate products and carries are exact even in binary64.
// Compute a*b+c modulo 2^64 and read operands without modifying them.
export const arithmetic = {
  javascript: `function combine(a, b, c) {
    const out = new Array(4).fill(0);
    let carry = 0;
    for (let k = 0; k < 4; k++) {
        carry += c[k];
        for (let j = 0; j <= k; j++) {
            carry += a[j]*b[k-j];
        }
        out[k] = carry % 65536;
        carry = Math.floor(carry / 65536);
    }
    return out;
}

function exclusive(a, b) {
    let x = a;
    let y = b;
    let weight = 1;
    let value = 0;
    while (x > 0 && y > 0) {
        value += weight*((x+y) % 2);
        weight *= 2;
        x = Math.floor(x / 2);
        y = Math.floor(y / 2);
    }
    return value + weight*(x+y);
}`,
  python: `def combine(a, b, c):
    word = [0] * 4
    for i in range(4):
        word[i] += c[i]
        for j in range(4-i):
            word[i+j] += a[i]*b[j]
        if i < 3:
            word[i+1] += word[i] // 65536
        word[i] = word[i] % 65536
    return word

def exclusive(a, b):
    x = a
    y = b
    place = 1
    result = 0
    while x > 0 and y > 0:
        if x % 2 != y % 2:
            result += place
        x = x // 2
        y = y // 2
        place *= 2
    return result + (x+y)*place`,
  go: `func combine(a []int, b []int, c []int) []int {
    result := make([]int, 4)
    for i := 0; i < 4; i++ {
        carry := c[i]
        for j := i; j < 4; j++ {
            carry += result[j] + a[i]*b[j-i]
            result[j] = carry % 65536
            carry = carry / 65536
        }
    }
    return result
}

func exclusive(a int, b int) int {
    x := a
    y := b
    bit := 1
    result := 0
    for x > 0 || y > 0 {
        result += ((x+y)%2)*bit
        bit *= 2
        x = x/2
        y = y/2
    }
    return result
}`,
  rust: `fn combine(a: &[i64], b: &[i64], c: &[i64]) -> Vec<i64> {
    let mut result = vec![0; 4];
    let mut carry = 0;
    for i in 0..4 {
        let mut total = carry+c[i as usize];
        for j in 0..i+1 {
            total += a[(i-j) as usize]*b[j as usize];
        }
        result[i as usize] = total%65536;
        carry = total/65536;
    }
    return result;
}

fn exclusive(a: i64, b: i64) -> i64 {
    let mut x = a;
    let mut y = b;
    let mut bit = 1;
    let mut answer = 0;
    while x > 0 && y > 0 {
        if x%2 != y%2 {
            answer += bit;
        }
        bit *= 2;
        x = x/2;
        y = y/2;
    }
    return answer + bit*(x+y);
}`,
};

// XOR with a logical shift by (16*offset + log2(divisor)) bits.
// Negative offsets bring in zero digits from the low end.
export const shifted = {
  javascript: `function mix(a, offset, divisor) {
    const out = new Array(4).fill(0);
    for (let k = 0; k < 4; k++) {
        const pos = k + offset;
        let pair = 0;
        if (pos >= 0 && pos < 4) pair = a[pos];
        if (pos >= -1 && pos < 3) pair += 65536*a[pos+1];
        out[k] = exclusive(a[k], Math.floor(pair/divisor) % 65536);
    }
    return out;
}`,
  python: `def mix(word, offset, divisor):
    result = [0] * 4
    for i in range(4):
        j = i + offset
        part = 0
        if j >= 0 and j < 4:
            part = word[j] // divisor
        if j >= -1 and j < 3:
            part += (word[j+1] % divisor)*(65536 // divisor)
        result[i] = exclusive(word[i], part)
    return result`,
  go: `func mix(a []int, offset int, divisor int) []int {
    out := make([]int, 4)
    for i := 0; i < 4; i++ {
        base := offset+i
        pair := 0
        if base >= -1 && base < 3 {
            pair = a[base+1]*65536
        }
        if base >= 0 && base < 4 {
            pair += a[base]
        }
        out[i] = exclusive(a[i], pair/divisor%65536)
    }
    return out
}`,
  rust: `fn mix(a: &[i64], offset: i64, divisor: i64) -> Vec<i64> {
    let mut out = vec![0; 4];
    for i in 0..4 {
        let j = i+offset;
        let mut shifted = 0;
        if j >= 0 && j < 4 {
            shifted = a[j as usize]/divisor;
        }
        if j >= -1 && j < 3 {
            shifted += (a[(j+1) as usize]%divisor)*(65536/divisor);
        }
        out[i as usize] = exclusive(a[i as usize], shifted);
    }
    return out;
}`,
};
