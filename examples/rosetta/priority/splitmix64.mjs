import { arithmetic, shifted } from './word-arithmetic.mjs';
import { digits } from './word-streams.mjs';

// The carry out of 5*word is exactly floor(5*word / 2^64).
// Print the entire unsigned word by repeated division in base 65536.
export const splitmix = {
  pageid: 13007,
  revision: 418675,
  name: 'generate',
  inputs: [
    [digits(1234567n), 5, 0],
    [digits(987654321n), 100000, 1],
    [digits(0n), 5, 0],
    [digits(0xffffffffffffffffn), 5, 0],
    [digits(0x61c8864680b583ebn), 1, 0],
  ],
  expected: [
    '6457827717110365317 3203168211198807973 9817491932198370423 4593380528125082431 16408922859458223821',
    '20027 19892 20073 19978 20030',
    '16294208416658607535 7960286522194355700 487617019471545679 17909611376780542444 1961750202426094747',
    '16490336266968443936 16834447057089888969 4048727598324417001 7862637804313477842 13015481187462834606',
    '0',
  ],
  javascript: `${arithmetic.javascript}

${shifted.javascript}

function decimal(word) {
    const parts = [word[0], word[1], word[2], word[3]];
    let more = 1;
    let out = "";
    while (more > 0) {
        let digit = 0;
        more = 0;
        for (let k = 0; k < 4; k++) {
            const x = 65536*digit + parts[3-k];
            parts[3-k] = Math.floor(x/10);
            more += parts[3-k];
            digit = x%10;
        }
        out = \`\${digit}\${out}\`;
    }
    return out;
}

function generate(seed, n, histogram) {
    const step = [31765, 32586, 31161, 40503];
    const first = [58809, 7396, 18285, 48984];
    const second = [4587, 4913, 18875, 38096];
    const zero = [0, 0, 0, 0];
    const one = [1, 0, 0, 0];
    const bins = new Array(5).fill(0);
    let state = seed;
    let out = "";
    for (let i = 0; i < n; i++) {
        state = combine(state, one, step);
        const a = mix(state, 1, 16384);
        const b = combine(a, first, zero);
        const c = mix(b, 1, 2048);
        const d = combine(c, second, zero);
        const result = mix(d, 1, 32768);
        if (histogram === 1) {
            let carry = 0;
            for (let j = 0; j < 4; j++) {
                carry = Math.floor((5*result[j]+carry)/65536);
            }
            bins[carry]++;
        } else {
            if (i > 0) out += " ";
            out += decimal(result);
        }
    }
    if (histogram === 1) {
        return \`\${bins[0]} \${bins[1]} \${bins[2]} \${bins[3]} \${bins[4]}\`;
    }
    return out;
}`,
  python: `${arithmetic.python}

${shifted.python}

def decimal(word):
    parts = [0] * 4
    for i in range(4):
        parts[i] = word[3-i]
    answer = ""
    pos = 0
    while pos < 4:
        remainder = 0
        for j in range(pos, 4):
            temp = remainder*65536 + parts[j]
            parts[j] = temp // 10
            remainder = temp % 10
        answer = f"{remainder}{answer}"
        while pos < 4 and parts[pos] == 0:
            pos += 1
    return answer

def generate(seed, n, histogram):
    add = [31765, 32586, 31161, 40503]
    p = [58809, 7396, 18285, 48984]
    q = [4587, 4913, 18875, 38096]
    zero = [0, 0, 0, 0]
    unit = [1, 0, 0, 0]
    counts = [0] * 5
    output = ""
    state = seed
    for i in range(n):
        state = combine(add, unit, state)
        u = combine(mix(state, 1, 16384), p, zero)
        v = combine(mix(u, 1, 2048), q, zero)
        value = mix(v, 1, 32768)
        if histogram == 1:
            bucket = 0
            for k in range(4):
                bucket = (5*value[k] + bucket) // 65536
            counts[bucket] += 1
        else:
            if i > 0:
                output += " "
            output += decimal(value)
    if histogram == 1:
        return f"{counts[0]} {counts[1]} {counts[2]} {counts[3]} {counts[4]}"
    return output`,
  go: `${arithmetic.go}

${shifted.go}

func decimal(word []int) string {
    hi := word[2] + 65536*word[3]
    lo := word[0] + 65536*word[1]
    result := ""
    for hi > 0 || lo > 0 || result == "" {
        x := (hi%10)*4294967296 + lo
        hi = hi/10
        lo = x/10
        result = fmt.Sprintf("%v%v", x%10, result)
    }
    return result
}

func generate(seed []int, n int, histogram int) string {
    stride := []int{31765, 32586, 31161, 40503}
    first := []int{58809, 7396, 18285, 48984}
    second := []int{4587, 4913, 18875, 38096}
    zero := []int{0, 0, 0, 0}
    one := []int{1, 0, 0, 0}
    state := seed
    counts := make([]int, 5)
    text := ""
    for i := 0; i < n; i++ {
        state = combine(state, one, stride)
        x := mix(state, 1, 16384)
        y := combine(first, x, zero)
        z := mix(y, 1, 2048)
        w := combine(second, z, zero)
        value := mix(w, 1, 32768)
        if histogram == 1 {
            carry := 0
            for k := 0; k < 4; k++ {
                carry = (carry + 5*value[k])/65536
            }
            counts[carry]++
        } else {
            if i > 0 { text += " " }
            text += decimal(value)
        }
    }
    if histogram == 1 {
        return fmt.Sprintf("%v %v %v %v %v", counts[0], counts[1], counts[2], counts[3], counts[4])
    }
    return text
}`,
  rust: `${arithmetic.rust}

${shifted.rust}

fn decimal(word: Vec<i64>) -> String {
    let mut parts = word;
    let mut answer = String::new();
    let mut size = 4;
    while size > 0 {
        let mut digit = 0;
        let mut j = size;
        while j > 0 {
            j -= 1;
            let number = digit*65536 + parts[j as usize];
            digit = number%10;
            parts[j as usize] = number/10;
        }
        answer = format!("{}{}", digit, answer);
        while size > 0 && parts[(size-1) as usize] == 0 {
            size -= 1;
        }
    }
    return answer;
}

fn generate(seed: Vec<i64>, n: i64, histogram: i64) -> String {
    let step = vec![31765, 32586, 31161, 40503];
    let a = vec![58809, 7396, 18285, 48984];
    let b = vec![4587, 4913, 18875, 38096];
    let zero = vec![0; 4];
    let unit = vec![1, 0, 0, 0];
    let mut state = seed;
    let mut bins = vec![0; 5];
    let mut text = String::new();
    for i in 0..n {
        state = combine(&state, &unit, &step);
        let mut x = mix(&state, 1, 16384);
        x = combine(&x, &a, &zero);
        x = mix(&x, 1, 2048);
        x = combine(&x, &b, &zero);
        let result = mix(&x, 1, 32768);
        if histogram == 1 {
            let mut bin = 0;
            for k in 0..4 {
                bin = (5*result[k as usize]+bin)/65536;
            }
            bins[bin as usize] += 1;
        } else {
            if i > 0 { text.push_str(" "); }
            text.push_str(&decimal(result));
        }
    }
    if histogram == 1 {
        return format!("{} {} {} {} {}", bins[0], bins[1], bins[2], bins[3], bins[4]);
    }
    return text;
}`,
};
