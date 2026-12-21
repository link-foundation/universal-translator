import { arithmetic, shifted } from './word-arithmetic.mjs';

// Keep seeds exact when passed through a JavaScript number parser.
export function digits(n) {
  return [0n, 16n, 32n, 48n].map((k) => Number((n >> k) & 65535n));
}

// Xorshift* and PCG32 return a 32-bit value. Use the same observation
// loop for both, with a different state update and output permutation.
function stream32(task, init, step) {
  const pcg = task.inputs[0].length === 4;
  function helpers(id) {
    return pcg ? arithmetic[id] : `${arithmetic[id]}\n\n${shifted[id]}`;
  }
  return {
    ...task,
    name: 'generate',
    javascript: `${helpers('javascript')}

function generate(seed, ${pcg ? 'stream, ' : ''}n, histogram) {
    const bins = new Array(5).fill(0);
    let out = "";
    ${init.javascript}
    for (let i = 0; i < n; i++) {
        ${step.javascript}
        if (histogram === 1) {
            const bucket = Math.floor(5*value / 4294967296);
            bins[bucket]++;
        } else {
            if (i > 0) out += " ";
            out = \`\${out}\${value}\`;
        }
    }
    if (histogram === 1) {
        return \`\${bins[0]} \${bins[1]} \${bins[2]} \${bins[3]} \${bins[4]}\`;
    }
    return out;
}`,
    python: `${helpers('python')}

def generate(seed, ${pcg ? 'stream, ' : ''}n, histogram):
    bins = [0] * 5
    output = ""
    ${init.python}
    for i in range(n):
        ${step.python}
        if histogram == 1:
            bucket = 5*value // 4294967296
            bins[bucket] += 1
        else:
            if i > 0:
                output += " "
            output = f"{output}{value}"
    if histogram == 1:
        return f"{bins[0]} {bins[1]} {bins[2]} {bins[3]} {bins[4]}"
    return output`,
    go: `${helpers('go')}

func generate(seed []int, ${pcg ? 'stream []int, ' : ''}n int, histogram int) string {
    bins := make([]int, 5)
    text := ""
    ${init.go}
    for i := 0; i < n; i++ {
        ${step.go}
        if histogram == 1 {
            idx := value*5 / 4294967296
            bins[idx]++
        } else {
            if i > 0 { text += " " }
            text = fmt.Sprintf("%v%v", text, value)
        }
    }
    if histogram == 1 {
        return fmt.Sprintf("%v %v %v %v %v", bins[0], bins[1], bins[2], bins[3], bins[4])
    }
    return text
}`,
    rust: `${helpers('rust')}

fn generate(seed: Vec<i64>, ${pcg ? 'stream: Vec<i64>, ' : ''}n: i64, histogram: i64) -> String {
    let mut bins = vec![0; 5];
    let mut text = String::new();
    ${init.rust}
    for i in 0..n {
        ${step.rust}
        if histogram == 1 {
            let bin = value*5 / 4294967296;
            bins[bin as usize] += 1;
        } else {
            if i > 0 { text.push_str(" "); }
            text = format!("{}{}", text, value);
        }
    }
    if histogram == 1 {
        return format!("{} {} {} {} {}", bins[0], bins[1], bins[2], bins[3], bins[4]);
    }
    return text;
}`,
  };
}

export const xorshift = stream32(
  {
    pageid: 12998,
    revision: 418677,
    inputs: [
      [digits(1234567n), 5, 0],
      [digits(987654321n), 100000, 1],
      [digits(1n), 5, 0],
      [digits(0xffffffffffffffffn), 5, 0],
    ],
    expected: [
      '3540625527 2750739987 4037983143 1993361440 3809424708',
      '20103 19922 19937 20031 20007',
      '1206177355 2882512552 3117485455 1303648416 241277360',
      '4180462053 2415166680 879531507 3310800028 1814914367',
    ],
  },
  {
    javascript: `const factor = [56605, 20332, 62609, 9541];
    const zero = [0, 0, 0, 0];
    let state = seed;`,
    python: `factor = [56605, 20332, 62609, 9541]
    zero = [0, 0, 0, 0]
    state = seed`,
    go: `factor := []int{56605, 20332, 62609, 9541}
    zero := []int{0, 0, 0, 0}
    state := seed`,
    rust: `let factor = vec![56605, 20332, 62609, 9541];
    let zero = vec![0; 4];
    let mut state = seed;`,
  },
  {
    javascript: `state = mix(state, 0, 4096);
        state = mix(state, -2, 128);
        state = mix(state, 1, 2048);
        const product = combine(state, factor, zero);
        const value = product[2]+65536*product[3];`,
    python: `x = mix(state, 0, 4096)
        y = mix(x, -2, 128)
        state = mix(y, 1, 2048)
        word = combine(state, factor, zero)
        value = word[3]*65536 + word[2]`,
    go: `first := mix(state, 0, 4096)
        second := mix(first, -2, 128)
        state = mix(second, 1, 2048)
        result := combine(state, factor, zero)
        value := result[2] + result[3]*65536`,
    rust: `let p = mix(&state, 0, 4096);
        let q = mix(&p, -2, 128);
        state = mix(&q, 1, 2048);
        let word = combine(&state, &factor, &zero);
        let value = 65536*word[3]+word[2];`,
  }
);

// Extract bits 27..58 of state XOR (state >> 18). Split at bit 32
// before shifting so the largest intermediate is a 32-bit quantity.
export const pcg32 = stream32(
  {
    pageid: 12999,
    revision: 418676,
    inputs: [
      [digits(42n), digits(54n), 5, 0],
      [digits(987654321n), digits(1n), 100000, 1],
      [digits(0n), digits(0n), 5, 0],
      [digits(0xffffffffffffffffn), digits(0xffffffffffffffffn), 5, 0],
    ],
    expected: [
      '2707161783 2068313097 3122475824 2211639955 3215226955',
      '20049 20022 20115 19809 20005',
      '3837872008 932996374 1548399547 1612522464 473443212',
      '645251143 2004461623 2705697299 1600907046 1379681477',
    ],
  },
  {
    javascript: `const factor = [32557, 19605, 62509, 22609];
    const one = [1, 0, 0, 0];
    const increment = combine(stream, [2, 0, 0, 0], one);
    const start = combine(seed, one, increment);
    let state = combine(start, factor, increment);`,
    python: `factor = [32557, 19605, 62509, 22609]
    one = [1, 0, 0, 0]
    step = combine(stream, [2, 0, 0, 0], one)
    initial = combine(step, one, seed)
    state = combine(initial, factor, step)`,
    go: `factor := []int{32557, 19605, 62509, 22609}
    unit := []int{1, 0, 0, 0}
    plus := combine(stream, []int{2, 0, 0, 0}, unit)
    first := combine(seed, unit, plus)
    state := combine(first, factor, plus)`,
    rust: `let factor = vec![32557, 19605, 62509, 22609];
    let one = vec![1, 0, 0, 0];
    let two = vec![2, 0, 0, 0];
    let stride = combine(&stream, &two, &one);
    let start = combine(&seed, &one, &stride);
    let mut state = combine(&start, &factor, &stride);`,
  },
  {
    javascript: `const high = state[3]*65536 + state[2];
        const bits = (high % 134217728)*32 + Math.floor(state[1]/2048);
        const word = exclusive(bits, Math.floor(high/8192));
        const count = Math.floor(high/134217728);
        let scale = 1;
        for (let j = 0; j < count; j++) {
            scale *= 2;
        }
        const value = Math.floor(word/scale) + (word%scale)*Math.floor(4294967296/scale);
        state = combine(state, factor, increment);`,
    python: `upper = state[2] + 65536*state[3]
        mid = state[1]//2048 + 32*(upper%134217728)
        value = exclusive(upper//8192, mid)
        for j in range(state[3]//2048):
            value = value//2 + (value%2)*2147483648
        state = combine(state, factor, step)`,
    go: `hi := state[2]+65536*state[3]
        x := exclusive(hi/8192, hi%134217728*32 + state[1]/2048)
        r := state[3]/2048
        shift := 1
        for j := 0; j < r; j++ {
            shift *= 2
        }
        value := x/shift + (x%shift)*(4294967296/shift)
        state = combine(state, factor, plus)`,
    rust: `let upper = state[3]*65536 + state[2];
        let middle = (upper%134217728)*32 + state[1]/2048;
        let mut value = exclusive(middle, upper/8192);
        let mut rotations = upper/134217728;
        while rotations > 0 {
            value = value/2 + (value%2)*2147483648;
            rotations -= 1;
        }
        state = combine(&state, &factor, &stride);`,
  }
);
