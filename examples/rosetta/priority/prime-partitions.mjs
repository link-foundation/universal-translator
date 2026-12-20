import { withPackedSieve } from './odd-sieve.mjs';

function javascriptSource(strong) {
  const name = strong ? 'strength' : 'safety';
  const a = strong ? 36 : 35;
  const b = strong ? 37 : 40;
  const javascript = strong
    ? `      const value = last;
      const group = value * 2 - before - current;
      before = last;
      last = current;`
    : `      const value = current;
      let group = -1;
      const test = marked[Math.floor(i/4)];
      if (i === 2 || (i % 4 === 1 && test % 2 === 0) || (i % 4 === 3 && test < 2)) group = 1;`;
  return `function ${name}(limit) {
  let first = "";
  let second = "${strong ? '' : '2'}";
  let left = 0;
  let right = ${strong ? 0 : 1};
  let small = 0;
  let other = ${strong ? 0 : 1};${strong ? '\n  let before = 2;\n  let last = 3;' : ''}
  for (let i = ${strong ? 2 : 1}; i < half; i++) {
    const pair = marked[Math.floor(i/2)];
    if ((i % 2 === 0 && pair % 2 === 0) || (i % 2 === 1 && pair < 2)) {
      const current = i * 2 + 1;
${javascript}
      if (value < 10000000 && group > 0) {
        if (value < 1000000) small++;
        if (left < ${a}) {
          if (left > 0) first += " ";
          first = \`\${first}\${value}\`;
        }
        left++;
      }
      if (value < 10000000 && group < 0) {
        if (value < 1000000) other++;
        if (right < ${b}) {
          if (right > 0) second += " ";
          second = \`\${second}\${value}\`;
        }
        right++;
      }
    }
  }
  return \`\${first}\\n\${small}\\n\${left}\\n\${second}\\n\${other}\\n\${right}\`;
}`;
}

function pythonSource(strong) {
  const name = strong ? 'strength' : 'safety';
  const a = strong ? 36 : 35;
  const b = strong ? 37 : 40;
  const python = strong
    ? `            value = prior
            left = value - earlier
            right = nxt - value
            earlier = prior
            prior = nxt
            sign = left - right`
    : `            value = nxt
            test = (value - 1) // 2
            sign = -1
            if test == 2 or (test % 2 == 1 and marked[test // 2] == 0):
                sign = 1`;
  return `def ${name}(limit):
    top = ""
    bottom = "${strong ? '' : '2'}"
    above = 0
    below = ${strong ? 0 : 1}
    million = 0
    rest = ${strong ? 0 : 1}${strong ? '\n    earlier = 2\n    prior = 3' : ''}
    nxt = ${strong ? 5 : 3}
    while nxt < limit:
        if marked[nxt // 2] == 0:
${python}
            if sign < 0 and value < 10000000:
                below += 1
                if value < 1000000:
                    rest += 1
                if below <= ${b}:
                    if below > 1:
                        bottom += " "
                    bottom = f"{bottom}{value}"
            elif sign > 0 and value < 10000000:
                above += 1
                if value < 1000000:
                    million += 1
                if above <= ${a}:
                    if above > 1:
                        top += " "
                    top = f"{top}{value}"
        nxt += 2
    return f"{top}\\n{million}\\n{above}\\n{bottom}\\n{rest}\\n{below}"`;
}

function goSource(strong) {
  const name = strong ? 'strength' : 'safety';
  const a = strong ? 36 : 35;
  const b = strong ? 37 : 40;
  const go = strong
    ? `            v := middle
            sign := middle + middle - low - top
            low = middle
            middle = top`
    : `            v := top
            sign := -1
            if top == 5 || (top % 4 == 3 && marked[top/4] == 0) {
                sign = 1
            }`;
  return `func ${name}(limit int) string {
    one := ""
    two := "${strong ? '' : '2'}"
    highCount := 0
    lowCount := ${strong ? 0 : 1}
    highPrefix := 0
    lowPrefix := ${strong ? 0 : 1}${strong ? '\n    low := 2\n    middle := 3' : ''}
    for pos := ${strong ? 2 : 1}; pos < half; pos++ {
        if marked[pos] == 0 {
            top := pos + pos + 1
${go}
            if v < 10000000 {
                if sign > 0 {
                    highCount++
                    if v < 1000000 {
                        highPrefix++
                    }
                    if highCount <= ${a} {
                        if one != "" {
                            one += " "
                        }
                        one = fmt.Sprintf("%v%v",one,v)
                    }
                } else if sign < 0 {
                    lowCount++
                    if v < 1000000 {
                        lowPrefix++
                    }
                    if lowCount <= ${b} {
                        if two != "" {
                            two += " "
                        }
                        two = fmt.Sprintf("%v%v",two,v)
                    }
                }
            }
        }
    }
    return fmt.Sprintf("%v\\n%v\\n%v\\n%v\\n%v\\n%v",one,highPrefix,highCount,two,lowPrefix,lowCount)
}`;
}

function rustSource(strong) {
  const name = strong ? 'strength' : 'safety';
  const a = strong ? 36 : 35;
  const b = strong ? 37 : 40;
  const rust = strong
    ? `            let n = previous;
            let gap = prime - previous;
            let difference = prior - gap;
            previous = prime;
            prior = gap;`
    : `            let n = prime;
            let mut difference = -1;
            if n == 5 || (n % 4 == 3 && marked[(i/2) as usize] == 0) {
                difference = 1;
            }`;
  return `fn ${name}(limit: i64) -> String {
    let mut positive = String::new();
    let mut negative = String::from("${strong ? '' : '2'}");
    let mut yes = 0;
    let mut no = ${strong ? 0 : 1};
    let mut early = 0;
    let mut later = ${strong ? 0 : 1};${strong ? '\n    let mut previous = 3;\n    let mut prior = 1;' : ''}
    let mut i = ${strong ? 2 : 1};
    while i < half {
        if marked[i as usize] == 0 {
            let prime = i * 2 + 1;
${rust}
            if n < 10000000 && difference > 0 {
                if yes < ${a} {
                    if yes > 0 {
                        positive.push_str(" ");
                    }
                    positive = format!("{}{}",positive,n);
                }
                yes += 1;
                if n < 1000000 {
                    early += 1;
                }
            }
            if n < 10000000 && difference < 0 {
                if no < ${b} {
                    if no > 0 {
                        negative.push_str(" ");
                    }
                    negative = format!("{}{}",negative,n);
                }
                no += 1;
                if n < 1000000 {
                    later += 1;
                }
            }
        }
        i += 1;
    }
    return format!("{}\\n{}\\n{}\\n{}\\n{}\\n{}",positive,early,yes,negative,later,no);
}`;
}

// Both partitions report a prefix and the counts below one and ten
// million. Sieve past the first prime above the upper bound so every
// interior prime, including the last, has both neighbors.
function partition(strong) {
  const name = strong ? 'strength' : 'safety';
  return {
    pageid: strong ? 12161 : 12088,
    revision: strong ? 419375 : 419366,
    name,
    inputs: [[strong ? 10000100 : 10000000]],
    expected: strong
      ? [
          '11 17 29 37 41 59 67 71 79 97 101 107 127 137 149 163 179 191 197 223 227 239 251 269 277 281 307 311 331 347 367 379 397 419 431 439\n37723\n320991\n3 7 13 19 23 31 43 47 61 73 83 89 103 109 113 131 139 151 167 181 193 199 229 233 241 271 283 293 313 317 337 349 353 359 383 389 401\n37780\n321750',
        ]
      : [
          '5 7 11 23 47 59 83 107 167 179 227 263 347 359 383 467 479 503 563 587 719 839 863 887 983 1019 1187 1283 1307 1319 1367 1439 1487 1523 1619\n4324\n30657\n2 3 13 17 19 29 31 37 41 43 53 61 67 71 73 79 89 97 101 103 109 113 127 131 137 139 149 151 157 163 173 181 191 193 197 199 211 223 229 233\n74174\n633922',
        ],
    ...withPackedSieve({
      javascript: javascriptSource(strong),
      python: pythonSource(strong),
      go: goSource(strong),
      rust: rustSource(strong),
    }),
  };
}

export const primePartitions = [partition(false), partition(true)];
