// Enumerate nondecreasing digit combinations with repetition. At
// position p the number of distinct orderings grows by (p+1)/r,
// where r is the new multiplicity of the appended digit. Count those
// reaching 1 and subtract from the nonzero population to obtain the
// number reaching 89. Independently convolve ordered digit positions.
function expected([width]) {
  let dist = [1];
  for (let i = 0; i < width; i++) {
    const next = Array(dist.length + 81).fill(0);
    dist.forEach((ways, sum) => {
      for (let d = 0; d < 10; d++) {
        next[sum + d * d] += ways;
      }
    });
    dist = next;
  }
  return String(
    dist.reduce((sum, ways, value) => {
      if (value === 0) {
        return sum;
      }
      let n = value;
      while (n !== 1 && n !== 89) {
        n = [...String(n)].reduce((a, d) => a + Number(d) ** 2, 0);
      }
      return n === 89 ? sum + ways : sum;
    }, 0)
  );
}
const inputs = [[1], [2], [7], [8], [11], [14]];
export const happyTable = {
  javascript: `  const happy = new Array(width * 81 + 1).fill(0);
  for (let start = 1; start < width * 81 + 1; start++) {
    let n = start;
    while (n !== 1 && n !== 89) {
      let nextSum = 0;
      while (n > 0) {
        const digit = n % 10;
        nextSum += digit * digit;
        n = Math.floor(n / 10);
      }
      n = nextSum;
    }
    if (n === 1) {
      happy[start] = 1;
    }
  }`,
  python: `    happy = [0] * (width * 81 + 1)
    for start in range(1, width * 81 + 1):
        n = start
        while n != 1 and n != 89:
            nextSum = 0
            while n > 0:
                digit = n % 10
                nextSum += digit * digit
                n = n // 10
            n = nextSum
        if n == 1:
            happy[start] = 1`,
  go: `  happy := make([]int, width * 81 + 1)
  for start := 1; start < width * 81 + 1; start++ {
    n := start
    for n != 1 && n != 89 {
      nextSum := 0
      for n > 0 {
        digit := n % 10
        nextSum += digit * digit
        n = n / 10
      }
      n = nextSum
    }
    if n == 1 {
      happy[start] = 1
    }
  }`,
  rust: `  let mut happy = vec![0; (width * 81 + 1) as usize];
  for start in 1..width * 81 + 1 {
    let mut n = start;
    while n != 1 && n != 89 {
      let mut nextSum = 0;
      while n > 0 {
        let digit = n % 10;
        nextSum += digit * digit;
        n = n / 10;
      }
      n = nextSum;
    }
    if n == 1 {
      happy[(start) as usize] = 1;
    }
  }`,
};
const chains = {
  pageid: 10310,
  revision: 420805,
  inputs,
  expected: inputs.map(expected),
  name: `chains`,
  javascript: `function chains(width) {
${happyTable.javascript}
  const digits = new Array(width + 1).fill(0);
  const runs = new Array(width + 1).fill(0);
  const sums = new Array(width + 1).fill(0);
  const ways = new Array(width + 1).fill(0);
  ways[0] = 1;
  let population = 1;
  for (let j = 0; j < width; j++) {
    population = population * 10;
  }
  let reachesOne = 0;
  let pos = 1;
  while (pos > 0) {
    if (digits[pos] > 9) {
      pos -= 1;
      if (pos > 0) {
        digits[pos] += 1;
      }
    } else {
      const d = digits[pos];
      let copies = 1;
      if (d === digits[pos - 1]) {
        copies += runs[pos - 1];
      }
      runs[pos] = copies;
      const total = sums[pos - 1] + d * d;
      sums[pos] = total;
      const weight = Math.floor(ways[pos - 1] * pos / copies);
      ways[pos] = weight;
      if (pos === width) {
        if (total > 0 && happy[total] === 1) {
          reachesOne += weight;
        }
        digits[pos] += 1;
      } else {
        pos += 1;
        digits[pos] = d;
      }
    }
  }
  const answer = population - 1 - reachesOne;
  let out = "";
  out = \`\${out}\${answer}\`;
  return out;
}`,
  python: `def chains(width):
${happyTable.python}
    digits = [0] * (width + 1)
    runs = [0] * (width + 1)
    sums = [0] * (width + 1)
    ways = [0] * (width + 1)
    ways[0] = 1
    population = 1
    for j in range(0, width):
        population = population * 10
    reachesOne = 0
    pos = 1
    while pos > 0:
        if digits[pos] > 9:
            pos -= 1
            if pos > 0:
                digits[pos] += 1
        else:
            d = digits[pos]
            copies = 1
            if d == digits[pos - 1]:
                copies += runs[pos - 1]
            runs[pos] = copies
            total = sums[pos - 1] + d * d
            sums[pos] = total
            weight = ways[pos - 1] * pos // copies
            ways[pos] = weight
            if pos == width:
                if total > 0 and happy[total] == 1:
                    reachesOne += weight
                digits[pos] += 1
            else:
                pos += 1
                digits[pos] = d
    answer = population - 1 - reachesOne
    out = ""
    out = f"{out}{answer}"
    return out`,
  go: `func chains(width int) string {
${happyTable.go}
  digits := make([]int, width + 1)
  runs := make([]int, width + 1)
  sums := make([]int, width + 1)
  ways := make([]int, width + 1)
  ways[0] = 1
  population := 1
  for j := 0; j < width; j++ {
    population = population * 10
  }
  reachesOne := 0
  pos := 1
  for pos > 0 {
    if digits[pos] > 9 {
      pos -= 1
      if pos > 0 {
        digits[pos] += 1
      }
    } else {
      d := digits[pos]
      copies := 1
      if d == digits[pos - 1] {
        copies += runs[pos - 1]
      }
      runs[pos] = copies
      total := sums[pos - 1] + d * d
      sums[pos] = total
      weight := ways[pos - 1] * pos / copies
      ways[pos] = weight
      if pos == width {
        if total > 0 && happy[total] == 1 {
          reachesOne += weight
        }
        digits[pos] += 1
      } else {
        pos += 1
        digits[pos] = d
      }
    }
  }
  answer := population - 1 - reachesOne
  out := ""
  out = fmt.Sprintf("%v%v", out, answer)
  return out
}`,
  rust: `fn chains(width: i64) -> String {
${happyTable.rust}
  let mut digits = vec![0; (width + 1) as usize];
  let mut runs = vec![0; (width + 1) as usize];
  let mut sums = vec![0; (width + 1) as usize];
  let mut ways = vec![0; (width + 1) as usize];
  ways[(0) as usize] = 1;
  let mut population: i64 = 1;
  for _j in 0..width {
    population = population * 10;
  }
  let mut reachesOne = 0;
  let mut pos = 1;
  while pos > 0 {
    if digits[(pos) as usize] > 9 {
      pos -= 1;
      if pos > 0 {
        digits[(pos) as usize] += 1;
      }
    } else {
      let d = digits[(pos) as usize];
      let mut copies = 1;
      if d == digits[(pos - 1) as usize] {
        copies += runs[(pos - 1) as usize];
      }
      runs[(pos) as usize] = copies;
      let total = sums[(pos - 1) as usize] + d * d;
      sums[(pos) as usize] = total;
      let weight = ways[(pos - 1) as usize] * pos / copies;
      ways[(pos) as usize] = weight;
      if pos == width {
        if total > 0 && happy[(total) as usize] == 1 {
          reachesOne += weight;
        }
        digits[(pos) as usize] += 1;
      } else {
        pos += 1;
        digits[(pos) as usize] = d;
      }
    }
  }
  let answer = population - 1 - reachesOne;
  let mut out = String::new();
  out = format!("{}{}", out, answer);
  return out;
}`,
};
export const squareChains = [chains];
