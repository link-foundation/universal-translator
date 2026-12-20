// Search bases in increasing order and report every matching exponent in
// the interval. Independently checked with BigInt in exponential-sums.mjs.
export const exponentialSums = {
  pageid: 19223,
  revision: 418653,
  name: 'powers',
  inputs: [
    [6, 9, 1],
    [53, 100, 1],
    [603, 100, 3],
  ],
  expected: [
    '',
    '7 4\n8 3\n9 2\n17 3\n18 3 6 7\n20 13\n22 4\n25 4\n26 3\n27 3 7\n28 4 5\n31 7\n34 7\n35 5\n36 4 5\n40 13\n43 7\n45 6\n46 5 8\n53 7',
    '18 3 6 7\n54 6 8 9\n90 19 20 21 22 28\n107 11 13 15\n181 16 18 19 20\n360 45 46 49 51\n370 48 54 57 59\n388 32 35 36\n523 39 42 44 45\n603 44 47 54',
  ],
  javascript: `function powers(limit, maximum, minimum) {
  let result = "";
  for (let n = 2; n <= limit; n++) {
    const groups = new Array(maximum + 1).fill(0);
    groups[0] = n;
    let used = 1;
    let count = 0;
    let matches = "";
    for (let p = 2; p <= maximum; p++) {
      let carry = 0;
      let sum = 0;
      for (let j = 0; j < used; j++) {
        const product = groups[j] * n + carry;
        groups[j] = product % 1000;
        carry = Math.trunc(product / 1000);
        const part = groups[j];
        sum += part % 10 + Math.trunc(part / 10) % 10 + Math.trunc(part / 100);
      }
      if (carry > 0) {
        groups[used] = carry;
        used++;
        sum += carry % 10 + Math.trunc(carry / 10) % 10 + Math.trunc(carry / 100);
      }
      if (sum === n) {
        matches = \`\${matches} \${p}\`;
        count++;
      }
    }
    if (count >= minimum) {
      if (result !== "") result += "\\n";
      result = \`\${result}\${n}\${matches}\`;
    }
  }
  return result;
}`,
  python: `def powers(limit, maximum, minimum):
    text = ""
    for base in range(2,limit + 1):
        digits = [0] * (maximum * 3 + 1)
        digits[0] = 1
        length = 1
        exponents = ""
        hits = 0
        for exponent in range(1,maximum + 1):
            carry = 0
            total = 0
            for index in range(length):
                carry += digits[index] * base
                digits[index] = carry % 10
                total += digits[index]
                carry = carry // 10
            while carry > 0:
                digits[length] = carry % 10
                total += digits[length]
                length += 1
                carry = carry // 10
            if exponent > 1 and total == base:
                exponents = f"{exponents} {exponent}"
                hits += 1
        if hits >= minimum:
            if text != "":
                text += "\\n"
            text = f"{text}{base}{exponents}"
    return text`,
  go: `func powers(limit int, maximum int, minimum int) string {
    out := ""
    for value := 2; value <= limit; value++ {
        blocks := make([]int, maximum + 1)
        blocks[0] = 1
        top := 0
        times := 0
        row := ""
        for power := 1; power <= maximum; power++ {
            overflow := 0
            for i := 0; i <= top; i++ {
                v := blocks[i] * value + overflow
                blocks[i] = v % 10000
                overflow = v / 10000
            }
            if overflow != 0 {
                top++
                blocks[top] = overflow
            }
            remaining := value
            for j := top; j >= 0 && remaining >= 0; j-- {
                part := blocks[j]
                for part > 0 {
                    remaining -= part % 10
                    part = part / 10
                }
            }
            if power > 1 && remaining == 0 {
                row = fmt.Sprintf("%v %v",row,power)
                times++
            }
        }
        if times >= minimum {
            if out != "" {
                out += "\\n"
            }
            out = fmt.Sprintf("%v%v%v",out,value,row)
        }
    }
    return out
}`,
  rust: `fn powers(limit: i64, maximum: i64, minimum: i64) -> String {
    let mut answer = String::new();
    for x in 2..limit + 1 {
        let mut pairs = vec![0; (maximum * 2 + 1) as usize];
        pairs[0] = x % 100;
        pairs[1] = x / 100;
        let mut size = 2;
        let mut list = String::new();
        let mut found = 0;
        for exp in 2..maximum + 1 {
            let mut j = 0;
            let mut sum = 0;
            let mut carry = 0;
            while j < size || carry > 0 {
                let v = pairs[j as usize] * x + carry;
                let pair = v % 100;
                pairs[j as usize] = pair;
                sum += pair / 10 + pair % 10;
                carry = v / 100;
                j += 1;
            }
            size = j;
            if sum == x {
                list = format!("{} {}",list,exp);
                found += 1;
            }
        }
        if found >= minimum {
            if answer != "" {
                answer += "\\n";
            }
            answer = format!("{}{}{}",answer,x,list);
        }
    }
    answer
}`,
};
