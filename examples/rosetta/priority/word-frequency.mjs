import { withText } from './strings.mjs';

// A word consists of ASCII letters, case folded. Break ties in order of
// first appearance. The oracle uses the host regexp, map and stable sort.
export function frequencyRun(text, n) {
  const counts = new Map();
  for (const [token] of text.matchAll(/[A-Za-z]+/gu)) {
    const key = token.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, n);
  return {
    files: { 'input.txt': text, 'count.txt': String(n) },
    stdout: top.map(([word, count]) => `${word} ${count}\n`).join(''),
  };
}

// A byte outside ASCII is always a delimiter, including every byte of a
// multibyte UTF-8 scalar. Avoid rescanning the book for each letter.
const programs = withText({
  javascript: `const request = readFileBytes("count.txt");
let n = 0;
for (const digit of request) {
    if (digit >= 48 && digit <= 57) n = 10*n + digit - 48;
}
const data = readFileBytes("input.txt");
const letters = ut_scalar_characters("abcdefghijklmnopqrstuvwxyz");
const heads = new Array(8192).fill(0);
const previous = [0];
const words = [""];
const counts = [0];
let word = "";
let bucket = 0;
const size = data.length;
for (let i=0; i<size+1; i++) {
    let c = 0;
    if (i < size) c = data[i];
    if (c >= 65 && c <= 90) c += 32;
    if (c >= 97 && c <= 122) {
        word += letters[c-97];
        bucket = (bucket*31+c) % 8192;
    } else if (word !== "") {
        let index = heads[bucket];
        while (index !== 0 && words[index] !== word) {
            index = previous[index];
        }
        if (index === 0) {
            index = words.length;
            words.push(word);
            counts.push(0);
            previous.push(heads[bucket]);
            heads[bucket] = index;
        }
        counts[index]++;
        word = "";
        bucket = 0;
    }
}
for (let rank=0; rank<n; rank++) {
    let best = 0;
    for (let j=1; j<words.length; j++) {
        if (counts[j] > counts[best]) best = j;
    }
    if (best === 0) break;
    console.log(\`\${words[best]} \${counts[best]}\`);
    counts[best] = 0;
}`,
  python: `digits = read_file_bytes("count.txt")
limit = 0
for d in digits:
    if d >= 48 and d <= 57:
        limit = limit * 10 + (d - 48)
document = read_file_bytes("input.txt")
alphabet = ut_scalar_characters("abcdefghijklmnopqrstuvwxyz")
heads = [0] * 10007
keys = [""]
links = [0]
freq = [0]
p = 0
end = len(document)
while p < end:
    token = ""
    slot = 0
    reading = True
    while p < end and reading:
        b = document[p]
        p += 1
        if b >= 97 and b <= 122:
            b -= 32
        if b >= 65 and b <= 90:
            token += alphabet[b - 65]
            slot = (slot * 27 + b - 64) % 10007
        else:
            reading = False
    if token != "":
        entry = heads[slot]
        while entry > 0 and keys[entry] != token:
            entry = links[entry]
        if entry > 0:
            freq[entry] += 1
        else:
            links.append(heads[slot])
            heads[slot] = len(keys)
            keys.append(token)
            freq.append(1)
while limit > 0:
    winner = 0
    for i in range(1,len(keys)):
        if freq[i] > freq[winner]:
            winner = i
    if winner == 0:
        break
    print(f"{keys[winner]} {freq[winner]}")
    freq[winner] = 0
    limit -= 1`,
  go: `func main() {
    input := utReadFileBytes("count.txt")
    wanted := 0
    for i := 0; i < len(input); i++ {
        if input[i] >= 48 && input[i] <= 57 {
            wanted = wanted*10 + input[i] - 48
        }
    }
    text := utReadFileBytes("input.txt")
    chars := ut_scalar_characters("abcdefghijklmnopqrstuvwxyz")
    labels := []string{""}
    frequencies := []int{0}
    next := []int{0}
    table := make([]int, 16381)
    hash := 0
    key := ""
    for pos := 0; pos <= len(text); pos++ {
        index := -1
        if pos < len(text) {
            value := text[pos]
            if value >= 65 && value <= 90 {
                index = value - 65
            } else if value >= 97 && value <= 122 {
                index = value - 97
            }
        }
        if index >= 0 {
            key += chars[index]
            hash = (hash*37 + index + 1) % 16381
        } else if key != "" {
            at := table[hash]
            for at > 0 && labels[at] != key {
                at = next[at]
            }
            if at == 0 {
                at = len(labels)
                next = append(next, table[hash])
                table[hash] = at
                labels = append(labels, key)
                frequencies = append(frequencies, 0)
            }
            frequencies[at]++
            hash = 0
            key = ""
        }
    }
    for r := 0; r < wanted; r++ {
        best := 0
        for j := len(labels)-1; j > 0; j-- {
            if frequencies[j] >= frequencies[best] {
                best = j
            }
        }
        if frequencies[best] == 0 { break }
        fmt.Println(fmt.Sprintf("%v %v", labels[best], frequencies[best]))
        frequencies[best] = 0
    }
}`,
  rust: `fn main() {
    let count = read_file_bytes("count.txt");
    let mut n = 0;
    for position in 0..count.len() as i64 {
        let digit = count[position as usize];
        if digit >= 48 && digit <= 57 {
            n = n * 10 + digit - 48;
        }
    }
    let bytes = read_file_bytes("input.txt");
    let lower = ut_scalar_characters("abcdefghijklmnopqrstuvwxyz");
    let mut bins = vec![0; 32768];
    let mut chain = vec![0];
    let mut names = vec![String::new()];
    let mut sizes = vec![0];
    let mut cursor = 0;
    let size = bytes.len() as i64;
    while cursor < size {
        let mut name = String::new();
        let mut hash = 0;
        while cursor < size {
            let mut ch = bytes[cursor as usize];
            cursor += 1;
            if ch >= 65 && ch <= 90 {
                ch += 32;
            }
            if ch < 97 || ch > 122 { break; }
            name.push_str(&lower[(ch-97) as usize]);
            hash = (hash*131 + ch) % 32768;
        }
        if name != "" {
            let mut ix = bins[hash as usize];
            while ix != 0 && names[ix as usize] != name {
                ix = chain[ix as usize];
            }
            if ix == 0 {
                chain.push(bins[hash as usize]);
                bins[hash as usize] = names.len() as i64;
                names.push(name.clone());
                sizes.push(1);
            } else {
                sizes[ix as usize] += 1;
            }
        }
    }
    while n > 0 {
        let mut selected = 0;
        let mut maximum = 0;
        for i in 1..sizes.len() as i64 {
            if sizes[i as usize] > maximum {
                selected = i;
                maximum = sizes[i as usize];
            }
        }
        if maximum == 0 { break; }
        println!("{}", format!("{} {}", names[selected as usize], maximum));
        sizes[selected as usize] = 0;
        n -= 1;
    }
}`,
});
export const wordFrequency = {
  pageid: 11717,
  revision: 420324,
  source: `import { readFileBytes } from "./common-library.mjs";\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_bytes\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::read_file_bytes;\n\n${programs.rust}\n`,
  },
  runs: [
    frequencyRun('', 10),
    // Exercise every implementation's bucket chains and revisit old words.
    frequencyRun('aaa iqi ntr abk maa ama cas AAA abk ama iqi', 10),
    frequencyRun('A whole book', 0),
    frequencyRun('The cat ate the CAT food. THE food was good.', 2),
    frequencyRun(
      "COLOR colour color-it's IT’S, 12it34 👋\r\n colour! naïve",
      20
    ),
    frequencyRun('one\ntwo\nONE\ntwo\nthree\nTHREE', 2),
    frequencyRun('tail.split\nacross\nlines and an unterminated tail', 10),
  ],
};
