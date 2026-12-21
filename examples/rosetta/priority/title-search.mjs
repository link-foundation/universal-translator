import { readCatalog } from '../../../scripts/rosetta-catalog.mjs';
import { withText } from './strings.mjs';

const titles = (await readCatalog()).map(({ title }) => title);
const terms = [
  'Primordial primes',
  'Sunkist-Giuliani formula',
  'Sieve of Euripides',
  'Chowder numbers',
];

// The reference counts multiplicities and sorts every score. Each source
// instead consumes matching positions once. Keep file order on tied ratios.
function bigrams(text) {
  const counts = new Map();
  let total = 0;
  for (const word of text.toLowerCase().split(/\s+/u)) {
    const letters = [...word];
    for (let i = 1; i < letters.length; i++) {
      const pair = letters[i - 1] + letters[i];
      counts.set(pair, (counts.get(pair) ?? 0) + 1);
      total++;
    }
  }
  return { counts, total };
}

function search(words, queries) {
  const entries = words.map(bigrams);
  const stdout = queries.flatMap((term) => {
    const target = bigrams(term);
    const scores = entries.map(({ counts, total }, index) => {
      let common = 0;
      for (const [pair, n] of counts) {
        common += Math.min(n, target.counts.get(pair) ?? 0);
      }
      return { title: words[index], n: common * 2, d: total + target.total };
    });
    scores.sort((a, b) => b.n / b.d - a.n / a.d);
    return [
      term,
      ...scores.slice(0, 5).map(({ title, n, d }) => `${n}/${d} ${title}`),
    ];
  });
  return {
    files: { 'titles.txt': words.join('\n'), 'terms.txt': queries.join('\n') },
    stdout: [...stdout, ''].join('\n'),
  };
}

// All case pairs present in the pinned catalog, including Greek delta.
const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZΔÖÈŮÁŃÉŐÓ';
const lower = upper.toLowerCase();
const programs = withText({
  javascript: `function fold(text) {
  const caps = ut_scalar_characters("${upper}");
  const letters = ut_scalar_characters("${lower}");
  const input = ut_scalar_characters(text);
  let result = "";
  for (let i = 0; i < input.length; i++) {
    let c = input[i];
    if (c === "\\t") c = " ";
    let j = 0;
    while (j < caps.length && c !== caps[j]) j++;
    if (j < caps.length) c = letters[j];
    result += c;
  }
  return result;
}

const titles = readFileLines("titles.txt");
const terms = readFileLines("terms.txt");
for (let q = 0; q < terms.length; q++) {
  console.log(terms[q]);
  const query = ut_scalar_characters(fold(terms[q]));
  let width = 0;
  for (let a = 1; a < query.length; a++) {
    if (query[a - 1] !== " " && query[a] !== " ") width++;
  }
  const matches = new Array(titles.length).fill(0);
  const totals = new Array(titles.length).fill(0);
  for (let row = 0; row < titles.length; row++) {
    const word = ut_scalar_characters(fold(titles[row]));
    const used = new Array(query.length).fill(0);
    totals[row] = width;
    for (let b = 1; b < word.length; b++) {
      if (word[b - 1] !== " " && word[b] !== " ") {
        totals[row]++;
        let p = 1;
        while (p < query.length) {
          if (used[p] === 0 && query[p - 1] === word[b - 1] && query[p] === word[b]) {
            matches[row] += 2;
            used[p] = 1;
            p = query.length;
          }
          p++;
        }
      }
    }
  }
  for (let rank = 0; rank < 5 && rank < titles.length; rank++) {
    let best = 0;
    for (let j = 1; j < titles.length; j++) {
      if (matches[j] * totals[best] > matches[best] * totals[j]) best = j;
    }
    const n = matches[best];
    const d = totals[best];
    const title = titles[best];
    console.log(\`\${n}/\${d} \${title}\`);
    matches[best] = -1;
  }
}`,
  python: `def fold(text):
    upper = ut_scalar_characters("${upper}")
    lower = ut_scalar_characters("${lower}")
    output = ""
    for letter in ut_scalar_characters(text):
        k = len(upper) - 1
        while k >= 0 and upper[k] != letter:
            k -= 1
        if k >= 0:
            output += lower[k]
        elif letter == "\\t":
            output += " "
        else:
            output += letter
    return output

words = read_file_lines("titles.txt")
queries = read_file_lines("terms.txt")
for term in queries:
    print(term)
    request = ut_scalar_characters(fold(term))
    top = [0] * (6)
    above = [0] * (6)
    below = [0] * (6)
    count = 0
    for i in range(len(words)):
        letters = ut_scalar_characters(fold(words[i]))
        taken = [0] * (len(letters))
        mass = 0
        hits = 0
        for j in range(1, len(letters)):
            if letters[j] != " " and letters[j - 1] != " ":
                mass += 1
        for k in range(1, len(request)):
            if request[k] != " " and request[k - 1] != " ":
                mass += 1
                pos = len(letters) - 1
                while pos > 0:
                    if taken[pos] == 0 and letters[pos] == request[k] and letters[pos - 1] == request[k - 1]:
                        taken[pos] = 1
                        hits += 2
                        pos = 0
                    pos -= 1
        slot = count
        while slot > 0 and hits * below[slot - 1] > mass * above[slot - 1]:
            top[slot] = top[slot - 1]
            above[slot] = above[slot - 1]
            below[slot] = below[slot - 1]
            slot -= 1
        top[slot] = i
        above[slot] = hits
        below[slot] = mass
        if count < 5:
            count += 1
    for r in range(count):
        numerator = above[r]
        denominator = below[r]
        title = words[top[r]]
        print(f"{numerator}/{denominator} {title}")`,
  go: `func fold(source string) string {
    characters := ut_scalar_characters(source)
    keys := ut_scalar_characters("${upper}")
    values := ut_scalar_characters("${lower}")
    result := ""
    for i := 0; i < len(characters); i++ {
        symbol := characters[i]
        if symbol == "\\t" {
            symbol = " "
        }
        for j := 0; j < len(keys); j++ {
            if keys[j] == symbol {
                symbol = values[j]
            }
        }
        result += symbol
    }
    return result
}

func main() {
    names := utReadFileLines("titles.txt")
    terms := utReadFileLines("terms.txt")
    for _, term := range terms {
        fmt.Println(term)
        query := ut_scalar_characters(fold(term))
        score := make([]int, len(names))
        weight := make([]int, len(names))
        for i := 0; i < len(names); i++ {
            candidate := ut_scalar_characters(fold(names[i]))
            used := make([]int, len(query))
            for j := 1; j < len(query); j++ {
                if query[j] != " " && query[j - 1] != " " {
                    weight[i]++
                }
            }
            for end := len(candidate) - 1; end > 0; end-- {
                if candidate[end] != " " && candidate[end - 1] != " " {
                    weight[i]++
                    at := len(query) - 1
                    for at > 0 {
                        if used[at] == 0 && candidate[end] == query[at] && candidate[end - 1] == query[at - 1] {
                            score[i] += 2
                            used[at] = 1
                            at = 0
                        }
                        at--
                    }
                }
            }
        }
        for step := 0; step < len(names) && step < 5; step++ {
            best := len(names) - 1
            for index := best - 1; index >= 0; index-- {
                if score[index] * weight[best] >= score[best] * weight[index] {
                    best = index
                }
            }
            n := score[best]
            d := weight[best]
            text := names[best]
            fmt.Printf("%d/%d %s\\n", n, d, text)
            score[best] = -1
        }
    }
}`,
  rust: `fn fold(text: &str) -> String {
    let uppercase = ut_scalar_characters("${upper}");
    let lowercase = ut_scalar_characters("${lower}");
    let mut output = String::new();
    for letter in ut_scalar_characters(text) {
        let mut i: i64 = 0;
        while i < uppercase.len() as i64 && uppercase[i as usize] != letter {
            i += 1;
        }
        if i < uppercase.len() as i64 {
            output.push_str(&lowercase[i as usize]);
        } else if letter == "\\t" {
            output.push_str(" ");
        } else {
            output.push_str(&letter);
        }
    }
    return output;
}

fn main() {
    let titles = read_file_lines("titles.txt");
    let terms = read_file_lines("terms.txt");
    let size = titles.len() as i64;
    for term in terms {
        println!("{}", term);
        let target = ut_scalar_characters(&fold(&term));
        let m = target.len() as i64;
        let mut numerators = vec![0; size as usize];
        let mut denominators = vec![0; size as usize];
        for row in 0..size {
            let item = ut_scalar_characters(&fold(&titles[row as usize]));
            let n = item.len() as i64;
            let mut used = vec![0; n as usize];
            let mut denominator = 0;
            let mut overlap = 0;
            for k in 1..n {
                if item[k as usize] != " " && item[(k - 1) as usize] != " " {
                    denominator += 1;
                }
            }
            for j in 1..m {
                if target[j as usize] != " " && target[(j - 1) as usize] != " " {
                    denominator += 1;
                    let mut start = 1;
                    while start < n {
                        if used[start as usize] == 0 && target[j as usize] == item[start as usize] && target[(j - 1) as usize] == item[(start - 1) as usize] {
                            overlap += 1;
                            used[start as usize] = 1;
                            start = n;
                        }
                        start += 1;
                    }
                }
            }
            numerators[row as usize] = overlap * 2;
            denominators[row as usize] = denominator;
        }
        let mut rank = 0;
        while rank < 5 && rank < size {
            let mut winner = 0;
            for candidate in 1..size {
                if numerators[candidate as usize] * denominators[winner as usize] > numerators[winner as usize] * denominators[candidate as usize] {
                    winner = candidate;
                }
            }
            let top = numerators[winner as usize];
            let bottom = denominators[winner as usize];
            let name = titles[winner as usize].clone();
            println!("{}/{} {}", top, bottom, name);
            numerators[winner as usize] = -1;
            rank += 1;
        }
    }
}`,
});

export const titleSearch = {
  pageid: 18182,
  revision: 417638,
  source: `import { readFileLines } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_lines\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::read_file_lines;\n\n${programs.rust}\n`,
  },
  runs: [
    search(titles, terms),
    search(
      ['AA', 'aa aa', 'aAa', 'aaaaaa', 'AAA!', 'a', 'åa'],
      ['AAAA', 'aa\taa!', 'aa!']
    ),
    search(['ÉΔ', 'δé', 'é Δ', 'δéδ'], ['éδ']),
  ],
};
