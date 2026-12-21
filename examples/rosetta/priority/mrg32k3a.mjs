// Each product stays within 53 bits. Reduce before adding the modulus
// so remainder operators with either sign convention agree.
export const mrg = {
  pageid: 13005,
  revision: 417560,
  name: 'generate',
  inputs: [
    [1234567, 5, 0],
    [987654321, 100000, 1],
    [1, 6, 0],
    [4294967087, 6, 0],
  ],
  expected: [
    '1459213977 2827710106 4245671317 3877608661 2595287583',
    '20002 20060 19948 20059 19931',
    '4294439476 798392476 1012402089 1268414425 3353586348 937724302',
    '937609846 3442205246 3380007350 101355514 3738266357 843329142',
  ],
  javascript: `function residue(x, m) {
    return (x % m + m) % m;
}
function generate(seed, n, histogram) {
    const bins = new Array(5).fill(0);
    let out = "";
    let a = seed;
    let b = 0;
    let c = 0;
    let d = seed;
    let e = 0;
    let f = 0;
    for (let i = 0; i < n; i++) {
        const x = residue(1403580*b - 810728*c, 4294967087);
        const y = residue(527612*d - 1370589*f, 4294944443);
        c = b;
        b = a;
        a = x;
        f = e;
        e = d;
        d = y;
        const value = residue(x-y, 4294967087) + 1;
        if (histogram === 1) {
            const bucket = Math.floor(5*value / 4294967088);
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
  python: `def residue(x, m):
    return (x % m + m) % m

def generate(seed, n, histogram):
    bins = [0] * 5
    left = [seed, 0, 0]
    right = [seed, 0, 0]
    result = ""
    for i in range(n):
        x = residue(1403580*left[1] - 810728*left[2], 4294967087)
        y = residue(527612*right[0] - 1370589*right[2], 4294944443)
        left[2] = left[1]
        left[1] = left[0]
        left[0] = x
        right[2] = right[1]
        right[1] = right[0]
        right[0] = y
        value = residue(x-y, 4294967087) + 1
        if histogram == 1:
            bucket = 5*value // 4294967088
            bins[bucket] += 1
        else:
            if i > 0:
                result += " "
            result = f"{result}{value}"
    if histogram == 1:
        return f"{bins[0]} {bins[1]} {bins[2]} {bins[3]} {bins[4]}"
    return result`,
  go: `func residue(x int, m int) int {
    return (x % m + m) % m
}

func generate(seed int, n int, histogram int) string {
    bins := make([]int, 5)
    u := []int{seed, 0, 0}
    v := []int{seed, 0, 0}
    text := ""
    for i := 0; i < n; i++ {
        p := (i+1)%3
        q := (i+2)%3
        u[p] = residue(1403580*u[q] - 810728*u[p], 4294967087)
        v[p] = residue(527612*v[i%3] - 1370589*v[p], 4294944443)
        value := residue(u[p]-v[p], 4294967087) + 1
        if histogram == 1 {
            idx := value*5 / 4294967088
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
  rust: `fn residue(x: i64, m: i64) -> i64 {
    return (x % m + m) % m;
}

fn generate(seed: i64, n: i64, histogram: i64) -> String {
    let mut bins = vec![0; 5];
    let mut x = seed;
    let mut y = seed;
    let mut prev_x = 0;
    let mut prev_y = 0;
    let mut old_x = 0;
    let mut old_y = 0;
    let mut text = String::new();
    for i in 0..n {
        let next_x = residue(1403580*prev_x - 810728*old_x, 4294967087);
        let next_y = residue(527612*y - 1370589*old_y, 4294944443);
        old_x = prev_x;
        old_y = prev_y;
        prev_x = x;
        prev_y = y;
        x = next_x;
        y = next_y;
        let z = residue(x-y, 4294967087) + 1;
        if histogram == 1 {
            let bin = z*5 / 4294967088;
            bins[bin as usize] += 1;
        } else {
            if i > 0 { text.push_str(" "); }
            text = format!("{}{}", text, z);
        }
    }
    if histogram == 1 {
        return format!("{} {} {} {} {}", bins[0], bins[1], bins[2], bins[3], bins[4]);
    }
    return text;
}`,
};
