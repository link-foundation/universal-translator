// Full BigInt paths serve as the reference for the finite 1..10000
// domain. Check *all* terms for intersections, memoizing transitions.
const inputs = [[195], [196], [689], [10000]];
function outputs() {
  const transitions = new Map();
  const known = new Set();
  const milestones = new Set();
  const seeds = [];
  const palindromes = [];
  let related = 0;
  const results = [];
  for (let n = 1; n <= 10000; n++) {
    let x = BigInt(n);
    const path = [x];
    for (let k = 0; k < 500; k++) {
      if (!transitions.has(x)) {
        const y = x + BigInt([...String(x)].reverse().join(''));
        const text = String(y);
        transitions.set(x, text === [...text].reverse().join('') ? null : y);
      }
      x = transitions.get(x);
      if (x === null) {
        break;
      }
      path.push(x);
    }
    if (path.length === 501) {
      const point = path.find((value) => value >= 100000n);
      const joins = path.some((value) => known.has(value));
      if (!point || joins !== milestones.has(point)) {
        throw new Error('Unverified orbit merge');
      }
      milestones.add(point);
      if (joins) {
        related++;
      } else {
        seeds.push(n);
      }
      for (const value of path) {
        known.add(value);
      }
      if (String(n) === [...String(n)].reverse().join('')) {
        palindromes.push(n);
      }
    }
    if (inputs.some(([stop]) => stop === n)) {
      results.push([seeds.length, ...seeds, related, ...palindromes].join(' '));
    }
  }
  return results;
}
// For these prefixes every related trajectory joins a seed by the
// first six-digit term. Cache that exact term after checking 500 more
// steps so later arrivals can reuse the entire remaining horizon.
// The oracle above independently checks the resulting classification.
const task = {
  pageid: 10775,
  revision: 418666,
  inputs,
  expected: outputs(),
  name: `lychrel`,
  javascript: `function lychrel(limit) {
  let out = "";
  const seeds = new Array(limit).fill(0);
  const points = new Array(limit).fill(0);
  const palindromes = new Array(limit).fill(0);
  const digits = new Array(506).fill(0);
  const sums = new Array(506).fill(0);
  let count = 0;
  let related = 0;
  let matches = 0;
  for (let n = 1; n < limit + 1; n++) {
    let value = n;
    let pal = 0;
    let done = 0;
    let steps = 0;
    while (value < 100000 && done === 0 && steps <= 500) {
      let rev = 0;
      let x = value;
      while (x > 0) {
        rev = rev * 10 + x % 10;
        x = Math.floor(x / 10);
      }
      if (value === rev) {
        if (steps === 0) {
          pal = 1;
        } else {
          done = 1;
        }
      }
      value += rev;
      steps += 1;
    }
    if (done === 0) {
      let index = 0;
      while (index < count && points[index] !== value) {
        index += 1;
      }
      if (index < count) {
        related += 1;
      } else {
        let length = 0;
        let work = value;
        while (work > 0) {
          digits[length] = work % 10;
          work = Math.floor(work / 10);
          length += 1;
        }
        let rounds = 0;
        let cache = 1;
        while (rounds <= 500 && done === 0) {
          let i = 0;
          while (i * 2 < length && digits[i] === digits[length - i - 1]) {
            i += 1;
          }
          if (i * 2 >= length) {
            if (steps + rounds <= 500) {
              done = 1;
            }
            cache = 0;
            rounds = 501;
          } else {
            if (rounds < 500) {
              let carry = 0;
              for (let k = 0; k < length; k++) {
                const total = digits[k] + digits[length - k - 1] + carry;
                sums[k] = total % 10;
                carry = Math.floor(total / 10);
              }
              for (let k = 0; k < length; k++) {
                digits[k] = sums[k];
              }
              if (carry > 0) {
                digits[length] = carry;
                length += 1;
              }
            }
            rounds += 1;
          }
        }
        if (done === 0) {
          if (cache === 1) {
            points[count] = value;
          }
          seeds[count] = n;
          count += 1;
        }
      }
      if (done === 0 && pal === 1) {
        palindromes[matches] = n;
        matches += 1;
      }
    }
  }
  out = \`\${out}\${count}\`;
  for (let i = 0; i < count; i++) {
    out += " ";
    out = \`\${out}\${seeds[i]}\`;
  }
  out += " ";
  out = \`\${out}\${related}\`;
  for (let i = 0; i < matches; i++) {
    out += " ";
    out = \`\${out}\${palindromes[i]}\`;
  }
  return out;
}`,
  python: `def lychrel(limit):
    out = ""
    seeds = [0] * (limit)
    points = [0] * (limit)
    palindromes = [0] * (limit)
    digits = [0] * (506)
    sums = [0] * (506)
    count = 0
    related = 0
    matches = 0
    for n in range(1, limit + 1):
        value = n
        pal = 0
        done = 0
        steps = 0
        while value < 100000 and done == 0 and steps <= 500:
            rev = 0
            x = value
            while x > 0:
                rev = rev * 10 + x % 10
                x = x // 10
            if value == rev:
                if steps == 0:
                    pal = 1
                else:
                    done = 1
            value += rev
            steps += 1
        if done == 0:
            index = 0
            while index < count and points[index] != value:
                index += 1
            if index < count:
                related += 1
            else:
                length = 0
                work = value
                while work > 0:
                    digits[length] = work % 10
                    work = work // 10
                    length += 1
                rounds = 0
                cache = 1
                while rounds <= 500 and done == 0:
                    i = 0
                    while i * 2 < length and digits[i] == digits[length - i - 1]:
                        i += 1
                    if i * 2 >= length:
                        if steps + rounds <= 500:
                            done = 1
                        cache = 0
                        rounds = 501
                    else:
                        if rounds < 500:
                            carry = 0
                            for k in range(0, length):
                                total = digits[k] + digits[length - k - 1] + carry
                                sums[k] = total % 10
                                carry = total // 10
                            for k in range(0, length):
                                digits[k] = sums[k]
                            if carry > 0:
                                digits[length] = carry
                                length += 1
                        rounds += 1
                if done == 0:
                    if cache == 1:
                        points[count] = value
                    seeds[count] = n
                    count += 1
            if done == 0 and pal == 1:
                palindromes[matches] = n
                matches += 1
    out = f"{out}{count}"
    for i in range(0, count):
        out += " "
        out = f"{out}{seeds[i]}"
    out += " "
    out = f"{out}{related}"
    for i in range(0, matches):
        out += " "
        out = f"{out}{palindromes[i]}"
    return out`,
  go: `func lychrel(limit int) string {
  out := ""
  seeds := make([]int, limit)
  points := make([]int, limit)
  palindromes := make([]int, limit)
  digits := make([]int, 506)
  sums := make([]int, 506)
  count := 0
  related := 0
  matches := 0
  for n := 1; n < limit + 1; n++ {
    value := n
    pal := 0
    done := 0
    steps := 0
    for value < 100000 && done == 0 && steps <= 500 {
      rev := 0
      x := value
      for x > 0 {
        rev = rev * 10 + x % 10
        x = x / 10
      }
      if value == rev {
        if steps == 0 {
          pal = 1
        } else {
          done = 1
        }
      }
      value += rev
      steps += 1
    }
    if done == 0 {
      index := 0
      for index < count && points[index] != value {
        index += 1
      }
      if index < count {
        related += 1
      } else {
        length := 0
        work := value
        for work > 0 {
          digits[length] = work % 10
          work = work / 10
          length += 1
        }
        rounds := 0
        cache := 1
        for rounds <= 500 && done == 0 {
          i := 0
          for i * 2 < length && digits[i] == digits[length - i - 1] {
            i += 1
          }
          if i * 2 >= length {
            if steps + rounds <= 500 {
              done = 1
            }
            cache = 0
            rounds = 501
          } else {
            if rounds < 500 {
              carry := 0
              for k := 0; k < length; k++ {
                total := digits[k] + digits[length - k - 1] + carry
                sums[k] = total % 10
                carry = total / 10
              }
              for k := 0; k < length; k++ {
                digits[k] = sums[k]
              }
              if carry > 0 {
                digits[length] = carry
                length += 1
              }
            }
            rounds += 1
          }
        }
        if done == 0 {
          if cache == 1 {
            points[count] = value
          }
          seeds[count] = n
          count += 1
        }
      }
      if done == 0 && pal == 1 {
        palindromes[matches] = n
        matches += 1
      }
    }
  }
  out = fmt.Sprintf("%v%v", out, count)
  for i := 0; i < count; i++ {
    out += " "
    out = fmt.Sprintf("%v%v", out, seeds[i])
  }
  out += " "
  out = fmt.Sprintf("%v%v", out, related)
  for i := 0; i < matches; i++ {
    out += " "
    out = fmt.Sprintf("%v%v", out, palindromes[i])
  }
  return out
}`,
  rust: `fn lychrel(limit: i64) -> String {
  let mut out = String::new();
  let mut seeds = vec![0; (limit) as usize];
  let mut points = vec![0; (limit) as usize];
  let mut palindromes = vec![0; (limit) as usize];
  let mut digits = vec![0; (506) as usize];
  let mut sums = vec![0; (506) as usize];
  let mut count = 0;
  let mut related = 0;
  let mut matches = 0;
  for n in 1..limit + 1 {
    let mut value = n;
    let mut pal = 0;
    let mut done = 0;
    let mut steps = 0;
    while value < 100000 && done == 0 && steps <= 500 {
      let mut rev = 0;
      let mut x = value;
      while x > 0 {
        rev = rev * 10 + x % 10;
        x = x / 10;
      }
      if value == rev {
        if steps == 0 {
          pal = 1;
        } else {
          done = 1;
        }
      }
      value += rev;
      steps += 1;
    }
    if done == 0 {
      let mut index = 0;
      while index < count && points[(index) as usize] != value {
        index += 1;
      }
      if index < count {
        related += 1;
      } else {
        let mut length = 0;
        let mut work = value;
        while work > 0 {
          digits[(length) as usize] = work % 10;
          work = work / 10;
          length += 1;
        }
        let mut rounds = 0;
        let mut cache = 1;
        while rounds <= 500 && done == 0 {
          let mut i = 0;
          while i * 2 < length && digits[(i) as usize] == digits[(length - i - 1) as usize] {
            i += 1;
          }
          if i * 2 >= length {
            if steps + rounds <= 500 {
              done = 1;
            }
            cache = 0;
            rounds = 501;
          } else {
            if rounds < 500 {
              let mut carry = 0;
              for k in 0..length {
                let total = digits[(k) as usize] + digits[(length - k - 1) as usize] + carry;
                sums[(k) as usize] = total % 10;
                carry = total / 10;
              }
              for k in 0..length {
                digits[(k) as usize] = sums[(k) as usize];
              }
              if carry > 0 {
                digits[(length) as usize] = carry;
                length += 1;
              }
            }
            rounds += 1;
          }
        }
        if done == 0 {
          if cache == 1 {
            points[(count) as usize] = value;
          }
          seeds[(count) as usize] = n;
          count += 1;
        }
      }
      if done == 0 && pal == 1 {
        palindromes[(matches) as usize] = n;
        matches += 1;
      }
    }
  }
  out = format!("{}{}", out, count);
  for i in 0..count {
    out.push_str(" ");
    out = format!("{}{}", out, seeds[(i) as usize]);
  }
  out.push_str(" ");
  out = format!("{}{}", out, related);
  for i in 0..matches {
    out.push_str(" ");
    out = format!("{}{}", out, palindromes[(i) as usize]);
  }
  return out;
}`,
};
export const reverseOrbits = [task];
