import { lookupSources } from './dictionary-lookups.mjs';

const patterns = [/(?<!c)ie/iu, /(?<!c)ei/iu, /cei/iu, /cie/iu];

function score(text, weighted) {
  const sums = [0, 0, 0, 0];
  for (const line of text.split(/\r?\n/u)) {
    const fields = line.trim().split(/[ \t]+/u);
    if (weighted && (fields.length !== 3 || !/^\d+$/u.test(fields[2]))) {
      continue;
    }
    for (const [i, pattern] of patterns.entries()) {
      if (pattern.test(fields[0])) {
        sums[i] += weighted ? Number(fields[2]) : 1;
      }
    }
  }
  const [ie, ei, cei, cie] = sums;
  const first = ie > 2 * ei;
  const second = cei > 2 * cie;
  return `${ie} ${ei} ${Number(first)}\n${cei} ${cie} ${Number(second)}\n${Number(first && second)}\n`;
}

function run(unix, bnc) {
  return {
    files: { 'unixdict.txt': unix, 'bnc.txt': bnc },
    stdout: score(unix, false) + score(bnc, true),
  };
}

export const spellingRule = {
  pageid: 9163,
  revision: 420230,
  count: 6,
  supplement: 'bnc.txt',
  run,
};

export function spellingFixture() {
  const sample = 'ie\nlie\nei\nceiling\nreceive\ncei\nscience';
  const frequencies = [
    '\tWord\tPoS\tFreq',
    'ieie   N   10',
    'Ei\tN\t5',
    '  CeI A 7 ',
    'CIE\tV 3',
    'cie and ei A 700',
    'ie N',
    'cie V 9 extra',
  ].join('\n');
  return {
    revision: spellingRule.revision,
    scope: 'priority',
    ...lookupSources(programs),
    runs: [
      run('', ''),
      run(sample, frequencies),
      run('lie\r\ncei\r\npie\r\n', 'Cieie N 4\r\ncei\tV\t9\r\n'),
    ],
  };
}

// Count each rule once per word, including words with several matches.
// Slots 0–3 describe unixdict. Slots 4–7 contain the weighted occurrences.
const programs = {
  javascript: `const frequencies = readFileLines("bnc.txt");
const totals = new Array(8).fill(0);
for (let row = 0; row < size + frequencies.length; row++) {
  let word = "";
  let weight = 1;
  let base = 0;
  if (row < size) {
    word = words[row];
  } else {
    base = 4;
    weight = 0;
    const line = frequencies[row - size];
    let field = 0;
    let gap = 1;
    let valid = 1;
    for (let i = 0; i < ut_scalar_length(line); i++) {
      const c = ut_scalar_at(line, i);
      if (c === " " || c === "\\t") {
        gap = 1;
      } else {
        field += gap;
        gap = 0;
        if (field === 1) word += c;
        if (field === 3) {
          let digit = 0;
          while (digit < 10 && c !== ut_scalar_at("0123456789", digit)) digit++;
          if (digit === 10) valid = 0;
          weight = weight * 10 + digit;
        }
      }
    }
    if (field !== 3 || valid === 0) weight = 0;
  }
  const found = new Array(4).fill(0);
  let prefix = 0;
  for (let p = 0; p + 1 < ut_scalar_length(word); p++) {
    const a = ut_scalar_at(word, p);
    const b = ut_scalar_at(word, p + 1);
    if ((a === "i" || a === "I") && (b === "e" || b === "E")) {
      found[prefix] = weight;
    }
    if ((a === "e" || a === "E") && (b === "i" || b === "I")) {
      found[prefix + 1] = weight;
    }
    prefix = 0;
    if (a === "c" || a === "C") prefix = 2;
  }
  for (let j = 0; j < 4; j++) totals[base + j] += found[j];
}
for (let batch = 0; batch < 2; batch++) {
  let both = 1;
  for (let rule = 0; rule < 2; rule++) {
    const yes = totals[batch * 4 + rule * 3];
    const no = totals[batch * 4 + 1 + rule];
    let plausible = 0;
    if (yes > 2 * no) {
      plausible = 1;
    } else {
      both = 0;
    }
    console.log(\`\${yes} \${no} \${plausible}\`);
  }
  console.log(both);
}`,
  python: `frequencies = read_file_lines("bnc.txt")
for batch in range(2):
    rows = size
    if batch == 1:
        rows = len(frequencies)
    counts = [0] * 4
    for i in range(rows):
        word = ""
        weight = 1
        if batch == 0:
            word = words[i]
        else:
            line = frequencies[i]
            weight = 0
            valid = 1
            field = 0
            blank = 1
            for j in range(ut_scalar_length(line)):
                char = ut_scalar_at(line, j)
                if char == " " or char == "\\t":
                    blank = 1
                else:
                    if blank == 1:
                        field += 1
                        blank = 0
                    if field == 1:
                        word += char
                    if field == 3:
                        value = -1
                        for digit in range(10):
                            if char == ut_scalar_at("0123456789", digit):
                                value = digit
                        if value < 0:
                            valid = 0
                        else:
                            weight = 10 * weight + value
            if field != 3 or valid == 0:
                weight = 0
        matches = [0] * 4
        previous = ""
        before = ""
        for pos in range(ut_scalar_length(word)):
            current = ut_scalar_at(word, pos)
            index = 0
            if before == "C" or before == "c":
                index = 2
            if (previous == "i" or previous == "I") and (current == "e" or current == "E"):
                matches[index] = 1
            if (previous == "e" or previous == "E") and (current == "i" or current == "I"):
                matches[index + 1] = 1
            before = previous
            previous = current
        for k in range(4):
            counts[k] += weight * matches[k]
    first = 0
    second = 0
    if counts[0] > counts[1] * 2:
        first = 1
    if counts[3] > counts[2] * 2:
        second = 1
    print(f"{counts[0]} {counts[1]} {first}")
    print(f"{counts[3]} {counts[2]} {second}")
    print(first * second)`,
  go: `frequencies := utReadFileLines("bnc.txt")
for list := 0; list < 2; list++ {
    totals := make([]int, 4)
    limit := size
    if list == 1 {
        limit = len(frequencies)
    }
    for row := 0; row < limit; row++ {
        weight := 1
        word := ""
        if list == 1 {
            line := frequencies[row]
            weight = 0
            field := 0
            gap := 1
            bad := 0
            for p := 0; p < ut_scalar_length(line); p++ {
                letter := ut_scalar_at(line, p)
                if letter != " " && letter != "\\t" {
                    field += gap
                    gap = 0
                    if field == 1 {
                        word += letter
                    }
                    if field == 3 {
                        d := 0
                        for d < 10 && ut_scalar_at("0123456789", d) != letter {
                            d++
                        }
                        if d < 10 {
                            weight = weight * 10 + d
                        } else {
                            bad++
                        }
                    }
                } else {
                    gap = 1
                }
            }
            if bad > 0 || field != 3 {
                weight = 0
            }
        } else {
            word = words[row]
        }
        seen := make([]int, 4)
        for i := 1; i < ut_scalar_length(word); i++ {
            left := ut_scalar_at(word, i - 1)
            right := ut_scalar_at(word, i)
            column := 0
            if i >= 2 {
                prefix := ut_scalar_at(word, i - 2)
                if prefix == "c" || prefix == "C" {
                    column = 2
                }
            }
            if (left == "i" || left == "I") && (right == "e" || right == "E") {
                seen[column] = weight
            }
            if (left == "e" || left == "E") && (right == "i" || right == "I") {
                seen[column + 1] = weight
            }
        }
        for k := 0; k < 4; k++ {
            totals[k] += seen[k]
        }
    }
    passed := 1
    for clause := 0; clause < 2; clause++ {
        yes := totals[3 * clause]
        no := totals[clause + 1]
        plausible := 0
        if yes > no + no {
            plausible = 1
        } else {
            passed = 0
        }
        fmt.Println(fmt.Sprintf("%v %v %v", yes, no, plausible))
    }
    fmt.Println(passed)
}`,
  rust: `let frequencies = read_file_lines("bnc.txt");
let mut totals = vec![0; 8];
for row in 0..(size + frequencies.len() as i64) {
    let mut entry = String::new();
    let mut weight = 1;
    let mut offset = 0;
    if row < size {
        entry = words[row as usize].clone();
    } else {
        offset = 4;
        let line = frequencies[(row - size) as usize].clone();
        let mut field = 0;
        let mut start = 1;
        let mut errors = 0;
        weight = 0;
        for i in 0..ut_scalar_length(&line) {
            let ch = ut_scalar_at(&line, i);
            if ch == " " || ch == "\\t" {
                start = 1;
            } else {
                field += start;
                start = 0;
                if field == 1 {
                    entry.push_str(&ch);
                }
                if field == 3 {
                    let mut d = 0;
                    while d < 10 && ut_scalar_at("0123456789", d) != ch {
                        d += 1;
                    }
                    if d == 10 {
                        errors += 1;
                    } else {
                        weight = 10 * weight + d;
                    }
                }
            }
        }
        if field != 3 || errors != 0 {
            weight = 0;
        }
    }
    let mut seen = vec![0; 4];
    let mut prefix = 0;
    let mut j = 0;
    while j + 1 < ut_scalar_length(&entry) {
        let a = ut_scalar_at(&entry, j);
        let b = ut_scalar_at(&entry, j + 1);
        if (a == "e" || a == "E") && (b == "i" || b == "I") {
            seen[(prefix + 1) as usize] = 1;
        }
        if (a == "i" || a == "I") && (b == "e" || b == "E") {
            seen[prefix as usize] = 1;
        }
        if a == "c" || a == "C" {
            prefix = 2;
        } else {
            prefix = 0;
        }
        j += 1;
    }
    for k in 0..4 {
        totals[(offset + k) as usize] += seen[k as usize] * weight;
    }
}
for batch in 0..2 {
    let base = batch * 4;
    let mut accepted = 0;
    for rule in 0..2 {
        let yes = totals[(base + 3 * rule) as usize];
        let no = totals[(base + rule + 1) as usize];
        let mut plausible = 0;
        if yes > no * 2 {
            plausible = 1;
            accepted += 1;
        }
        println!("{} {} {}", yes, no, plausible);
    }
    if accepted == 2 {
        println!("{}", 1);
    } else {
        println!("{}", 0);
    }
}`,
};
