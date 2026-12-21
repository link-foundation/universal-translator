import { withPackedSieve, withSieve } from './odd-sieve.mjs';

// Each adjacent pair contributes one transition. Keep the denominator
// exact, even for the three pairs containing 2 or 5.
const transitions = {
  pageid: 11037,
  revision: 418681,
  name: 'transitions',
  inputs: [
    [105000, 10000],
    [15500000, 1000000],
  ],
  expected: [
    '1 1 365 365/9999\n1 3 833 833/9999\n1 7 889 889/9999\n1 9 397 397/9999\n2 3 1 1/9999\n3 1 529 529/9999\n3 3 324 324/9999\n3 5 1 1/9999\n3 7 754 754/9999\n3 9 907 907/9999\n5 7 1 1/9999\n7 1 655 655/9999\n7 3 722 722/9999\n7 7 323 323/9999\n7 9 808 808/9999\n9 1 935 935/9999\n9 3 635 635/9999\n9 7 541 541/9999\n9 9 379 379/9999',
    '1 1 42853 42853/999999\n1 3 77475 77475/999999\n1 7 79453 79453/999999\n1 9 50153 50153/999999\n2 3 1 1/999999\n3 1 58255 58255/999999\n3 3 39668 39668/999999\n3 5 1 1/999999\n3 7 72827 72827/999999\n3 9 79358 79358/999999\n5 7 1 1/999999\n7 1 64230 64230/999999\n7 3 68595 68595/999999\n7 7 39603 39603/999999\n7 9 77586 77586/999999\n9 1 84596 84596/999999\n9 3 64371 64371/999999\n9 7 58130 58130/999999\n9 9 42843 42843/999999',
  ],
  ...withPackedSieve({
    javascript: `function transitions(limit, count) {
  const bins = new Array(100).fill(0);
  let prev = 2;
  let seen = 1;
  let i = 1;
  while (i < half && seen < count) {
    const pair = marked[Math.floor(i/2)];
    if ((i % 2 === 0 && pair % 2 === 0) || (i % 2 === 1 && pair < 2)) {
      const digit = (i * 2 + 1) % 10;
      const slot = prev * 10 + digit;
      bins[slot] = bins[slot] + 1;
      prev = digit;
      seen++;
    }
    i++;
  }
  let text = "";
  const total = seen - 1;
  for (let j = 0; j < 100; j++) {
    const n = bins[j];
    if (n > 0) {
      const left = Math.floor(j/10);
      const right = j % 10;
      if (text !== "") text += "\\n";
      text = \`\${text}\${left} \${right} \${n} \${n}/\${total}\`;
    }
  }
  return text;
}`,
    python: `def transitions(limit, count):
    counts = [0] * 100
    a = 2
    remaining = count - 1
    value = 3
    while remaining > 0 and value < limit:
        if marked[value // 2] == 0:
            b = value % 10
            pos = a * 10 + b
            counts[pos] += 1
            remaining -= 1
            a = b
        value += 2
    pairs = count - remaining - 1
    output = ""
    for x in range(10):
        for y in range(10):
            times = counts[10 * x + y]
            if times > 0:
                if output != "":
                    output += "\\n"
                output = f"{output}{x} {y} {times} {times}/{pairs}"
    return output`,
    go: `func transitions(limit int, count int) string {
    freq := make([]int, 100)
    previous := 2
    pairs := 0
    for index := 1; index < half; index++ {
        if pairs == count - 1 {
            break
        }
        if marked[index] == 0 {
            prime := index * 2 + 1
            bucket := previous % 10 * 10 + prime % 10
            freq[bucket]++
            previous = prime
            pairs++
        }
    }
    result := ""
    for code := 0; code < 100; code++ {
        times := freq[code]
        if times != 0 {
            x := code / 10
            y := code % 10
            if result != "" {
                result += "\\n"
            }
            result = fmt.Sprintf("%v%v %v %v %v/%v",result,x,y,times,times,pairs)
        }
    }
    return result
}`,
    rust: `fn transitions(limit: i64, count: i64) -> String {
    let mut frequency = vec![0; 100];
    let mut current = 3;
    let mut source = 20;
    let mut edges = 0;
    while current < limit && edges + 1 < count {
        if marked[(current/2) as usize] == 0 {
            let digit = current % 10;
            let key = source + digit;
            frequency[key as usize] += 1;
            source = digit * 10;
            edges += 1;
        }
        current += 2;
    }
    let mut text = String::new();
    let mut code = 0;
    while code < 100 {
        let n = frequency[code as usize];
        if n > 0 {
            let a = code / 10;
            let b = code % 10;
            if text != "" {
                text.push_str("\\n");
            }
            text = format!("{}{} {} {} {}/{}",text,a,b,n,n,edges);
        }
        code += 1;
    }
    return text;
}`,
  }),
};

// The first two qualifying pairs at each requested magnitude use
// widths through 108. A larger independent search checks this bound.
const gaps = {
  pageid: 14009,
  revision: 417258,
  name: 'gaps',
  inputs: [[2300000]],
  expected: [
    '10 4 7 6 23 16\n10 6 23 8 89 66\n100 14 113 16 1831 1718\n100 16 1831 18 523 1308\n1000 14 113 16 1831 1718\n1000 16 1831 18 523 1308\n10000 36 9551 38 30593 21042\n10000 38 30593 40 19333 11260\n100000 70 173359 72 31397 141962\n100000 72 31397 74 404597 373200\n1000000 100 396733 102 1444309 1047576\n1000000 106 1098847 108 2238823 1139976',
  ],
  ...withSieve({
    javascript: `function gaps(limit) {
  const starts = new Array(110).fill(0);
  let prev = 3;
  for (let i = 2; i < half; i++) {
    if (marked[i] === 0) {
      const prime = 2 * i + 1;
      const width = prime - prev;
      if (width < 110 && starts[width] === 0) starts[width] = prev;
      prev = prime;
    }
  }
  let output = "";
  let power = 10;
  while (power <= 1000000) {
    let found = 0;
    let d = 2;
    while (d <= 106 && found < 2) {
      const next = d + 2;
      const a = starts[d];
      const b = starts[next];
      let delta = a - b;
      if (delta < 0) delta = -delta;
      if (a > 0 && b > 0 && delta > power) {
        if (output !== "") output += "\\n";
        output = \`\${output}\${power} \${d} \${a} \${next} \${b} \${delta}\`;
        found++;
      }
      d += 2;
    }
    power *= 10;
  }
  return output;
}`,
    python: `def gaps(limit):
    first = [0] * 55
    prior = 1
    for i in range(2, half):
        if marked[i] == 0:
            slot = i - prior
            if slot < 55 and first[slot] == 0:
                first[slot] = 2 * prior + 1
            prior = i
    result = ""
    threshold = 10
    while threshold <= 1000000:
        seen = 0
        for index in range(1, 54):
            x = first[index]
            y = first[index + 1]
            diff = y - x
            if x > y:
                diff = x - y
            if x > 0 and y > 0 and diff > threshold and seen < 2:
                left = index * 2
                right = left + 2
                if result != "":
                    result += "\\n"
                result = f"{result}{threshold} {left} {x} {right} {y} {diff}"
                seen += 1
        threshold *= 10
    return result`,
    go: `func gaps(limit int) string {
    origin := make([]int, 110)
    previous := 3
    for n := 5; n < limit; n += 2 {
        if marked[n/2] == 0 {
            size := n - previous
            if size < 110 && origin[size] == 0 {
                origin[size] = previous
            }
            previous = n
        }
    }
    text := ""
    magnitude := 10
    for magnitude <= 1000000 {
        remaining := 2
        for high := 4; high <= 108; high += 2 {
            low := high - 2
            start := origin[low]
            end := origin[high]
            distance := start - end
            if distance < 0 {
                distance = end - start
            }
            if remaining > 0 && start != 0 && end != 0 && distance > magnitude {
                if text != "" {
                    text += "\\n"
                }
                text = fmt.Sprintf("%v%v %v %v %v %v %v",text,magnitude,low,start,high,end,distance)
                remaining--
            }
        }
        magnitude *= 10
    }
    return text
}`,
    rust: `fn gaps(limit: i64) -> String {
    let mut first = vec![0; 110];
    let mut p0 = 3;
    let mut i = 2;
    while i < half {
        if marked[i as usize] == 0 {
            let value = 2 * i + 1;
            let gap = value - p0;
            if gap < 110 && first[gap as usize] == 0 {
                first[gap as usize] = p0;
            }
            p0 = value;
        }
        i += 1;
    }
    let mut result = String::new();
    let mut bound = 1;
    while bound < 1000000 {
        bound *= 10;
        let mut left = 2;
        let mut rows = 0;
        while rows < 2 && left < 108 {
            let right = left + 2;
            let a = first[left as usize];
            let b = first[right as usize];
            let mut width = b - a;
            if width < 0 {
                width = -width;
            }
            if width > bound && a != 0 && b != 0 {
                if result != "" {
                    result.push_str("\\n");
                }
                result = format!("{}{} {} {} {} {} {}",result,bound,left,a,right,b,width);
                rows += 1;
            }
            left += 2;
        }
    }
    return result;
}`,
  }),
};

export const primeNeighbors = [transitions, gaps];
