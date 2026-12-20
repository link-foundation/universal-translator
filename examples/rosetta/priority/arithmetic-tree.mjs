import { withText } from './strings.mjs';

// Each input is well-formed and has nonzero divisors. The operator node
// stores child indices. No arithmetic on the terms happens until the
// tree is complete. Fractions keep division exact even inside a product.
const cases = [
  ['(1+3)*7', '28'],
  ['1+3*7', '22'],
  ['8-4-2', '2'],
  ['8-(4-2)', '6'],
  ['24 / 6 * 2', '8'],
  ['24 / (6 * 2)', '2'],
  ['1/2+1/3', '5/6'],
  ['(17-29)/8', '-3/2'],
  ['9/(3-5)', '-9/2'],
  ['2 / (3 / 4)', '8/3'],
  ['(12+4)/(8-4) * (9-3) - 25', '-1'],
  ['(( ( 0007 ) ))', '7'],
  ['3*(4+5)-27', '0'],
  ['12/3/2', '2'],
  ['1 - (0-7) * (6/3 + 2)', '29'],
];

export const arithmeticTree = withText({
  pageid: 783,
  revision: 420438,
  name: 'calculate',
  inputs: cases.map(([s]) => [s]),
  expected: cases.map(([, v]) => v),
  javascript: `function calculate(source) {
  const size = ut_scalar_length(source);
  const start = new Array(size).fill(0);
  const stop = new Array(size).fill(0);
  const branch = new Array(size).fill(0);
  const symbol = new Array(size).fill(0);
  const num = new Array(size).fill(0);
  const den = new Array(size).fill(1);
  stop[0] = size;
  let nodes = 1;
  let index = 0;
  while (index < nodes) {
    let split = -1;
    let score = size * 3;
    let depth = 0;
    for (let i = start[index]; i < stop[index]; i++) {
      const c = ut_scalar_at(source, i);
      if (c === "(") depth += 2;
      if (c === ")") depth -= 2;
      let code = 0;
      if (c === "+") code = 1;
      if (c === "-") code = 2;
      if (c === "*") code = 3;
      if (c === "/") code = 4;
      if (code > 0) {
        let rank = depth;
        if (code > 2) rank++;
        if (rank <= score) {
          score = rank;
          split = i;
          symbol[index] = code;
        }
      }
    }
    if (split < 0) {
      for (let j = start[index]; j < stop[index]; j++) {
        const cell = ut_scalar_at(source, j);
        for (let k = 0; k < 10; k++) {
          if (cell === ut_scalar_at("0123456789", k)) num[index] = num[index] * 10 + k;
        }
      }
    } else {
      branch[index] = nodes;
      start[nodes] = start[index];
      stop[nodes] = split;
      start[nodes + 1] = split + 1;
      stop[nodes + 1] = stop[index];
      nodes += 2;
    }
    index++;
  }
  while (index > 0) {
    index--;
    const op = symbol[index];
    if (op > 0) {
      const left = branch[index];
      const right = left + 1;
      const a = num[left];
      const b = den[left];
      const x = num[right];
      const y = den[right];
      if (op === 1) num[index] = a * y + x * b;
      if (op === 2) num[index] = a * y - x * b;
      if (op === 3) num[index] = a * x;
      den[index] = b * y;
      if (op === 4) {
        num[index] = a * y;
        den[index] = b * x;
      }
    }
  }
  let u = num[0];
  let v = den[0];
  if (u < 0) u = -u;
  if (v < 0) v = -v;
  while (v !== 0) {
    const rem = u % v;
    u = v;
    v = rem;
  }
  if (den[0] < 0) u = -u;
  const top = Math.trunc(num[0] / u);
  const bottom = Math.trunc(den[0] / u);
  if (bottom === 1) return \`\${top}\`;
  return \`\${top}/\${bottom}\`;
}`,
  python: `def calculate(text):
    length = ut_scalar_length(text)
    left = [0] * length
    right = [0] * length
    kind = [0] * length
    values = [0] * length
    scale = [1] * length
    stack = [0] * length
    operators = [0] * length
    level = 0
    count = 0
    pos = 0
    depth = 0
    while pos <= length:
        token = " "
        if pos < length:
            token = ut_scalar_at(text,pos)
        if token == "(":
            operators[level] = 0
            level += 1
        elif pos == length or token == ")" or token == "+" or token == "-" or token == "*" or token == "/":
            code = 0
            for k in range(4):
                if token == ut_scalar_at("+-*/",k):
                    code = k + 1
            while level > 0 and operators[level-1] != 0:
                current = operators[level-1]
                if current <= 2 and code > 2:
                    break
                level -= 1
                kind[count] = current
                depth -= 1
                right[count] = stack[depth]
                left[count] = stack[depth-1]
                stack[depth-1] = count
                count += 1
            if token == ")":
                level -= 1
            if code > 0:
                operators[level] = code
                level += 1
        elif token != " ":
            while pos < length:
                ch = ut_scalar_at(text,pos)
                digit = 0
                while digit < 10 and ut_scalar_at("0123456789",digit) != ch:
                    digit += 1
                if digit == 10:
                    break
                values[count] = values[count] * 10 + digit
                pos += 1
            pos -= 1
            stack[depth] = count
            count += 1
            depth += 1
        pos += 1
    for i in range(count):
        op = kind[i]
        if op != 0:
            a = left[i]
            b = right[i]
            scale[i] = scale[a] * scale[b]
            if op == 1:
                values[i] = values[a] * scale[b] + values[b] * scale[a]
            elif op == 2:
                values[i] = values[a] * scale[b] - values[b] * scale[a]
            elif op == 3:
                values[i] = values[a] * values[b]
            else:
                values[i] = values[a] * scale[b]
                scale[i] = scale[a] * values[b]
    root = stack[0]
    x = values[root]
    y = scale[root]
    if y < 0:
        x = -x
        y = -y
    g = x
    if g < 0:
        g = -g
    h = y
    while h > 0:
        rem = g % h
        g = h
        h = rem
    numerator = x // g
    denominator = y // g
    if denominator == 1:
        return f"{numerator}"
    return f"{numerator}/{denominator}"`,
  go: `func calculate(input string) string {
    n := ut_scalar_length(input)
    lo := make([]int,n)
    hi := make([]int,n)
    offset := make([]int,n)
    action := make([]int,n)
    nums := make([]int,n)
    dens := make([]int,n)
    hi[0] = n
    total := 1
    node := 0
    for node < total {
        dens[node] = 1
        depth := 0
        pivot := -1
        for pos := hi[node]-1; pos >= lo[node]; pos-- {
            ch := ut_scalar_at(input,pos)
            if ch == ")" {
                depth++
            } else if ch == "(" {
                depth--
            } else if depth == 0 {
                if ch == "+" || ch == "-" {
                    pivot = pos
                    break
                }
                if pivot < 0 && (ch == "*" || ch == "/") {
                    pivot = pos
                }
            }
        }
        if pivot >= 0 {
            action[node] = pivot
            offset[node] = total
            lo[total] = lo[node]
            hi[total] = pivot
            lo[total+1] = pivot+1
            hi[total+1] = hi[node]
            total += 2
            node++
        } else {
            for lo[node] < hi[node] && ut_scalar_at(input,lo[node]) == " " {
                lo[node]++
            }
            for hi[node] > lo[node] && ut_scalar_at(input,hi[node]-1) == " " {
                hi[node]--
            }
            if ut_scalar_at(input,lo[node]) == "(" {
                lo[node]++
                hi[node]--
            } else {
                for j := lo[node]; j < hi[node]; j++ {
                    digit := 0
                    for ut_scalar_at(input,j) != ut_scalar_at("0123456789",digit) {
                        digit++
                    }
                    nums[node] = nums[node]*10 + digit
                }
                node++
            }
        }
    }
    for node > 0 {
        node--
        if offset[node] > 0 {
            op := ut_scalar_at(input,action[node])
            a := offset[node]
            b := a+1
            x := nums[b]
            y := dens[b]
            if op == "/" {
                x = dens[b]
                y = nums[b]
            }
            if op == "-" {
                x = -x
            }
            dens[node] = dens[a]*y
            if op == "+" || op == "-" {
                nums[node] = nums[a]*y + x*dens[a]
            } else {
                nums[node] = nums[a]*x
            }
        }
    }
    top := nums[0]
    bottom := dens[0]
    if bottom < 0 {
        top = -top
        bottom = -bottom
    }
    factor := bottom
    rest := top
    if rest < 0 {
        rest = -rest
    }
    for rest > 0 {
        next := factor % rest
        factor = rest
        rest = next
    }
    if bottom == factor {
        return fmt.Sprintf("%v",top/factor)
    }
    return fmt.Sprintf("%v/%v",top/factor,bottom/factor)
}`,
  rust: `fn calculate(text: &str) -> String {
    let n = ut_scalar_length(text);
    let mut nums = vec![0; n as usize];
    let mut dens = vec![1; n as usize];
    let mut ranks = vec![0; n as usize];
    let mut tags = vec![0; n as usize];
    let mut left = vec![0; n as usize];
    let mut right = vec![0; n as usize];
    let mut level = 0;
    let mut count = 0;
    let mut number = 0;
    for k in 0..n {
        let c = ut_scalar_at(text,k);
        if c == "(" {
            level += 2;
        } else if c == ")" {
            level -= 2;
        } else if c == "+" || c == "-" || c == "*" || c == "/" {
            let mut op = 1;
            if c == "-" {
                op = 2;
            }
            if c == "*" {
                op = 3;
            }
            if c == "/" {
                op = 4;
            }
            tags[count as usize] = op;
            ranks[count as usize] = level + (op + 1) / 2;
            count += 1;
            number = 0;
        } else if c != " " {
            let mut digit = 0;
            while ut_scalar_at("0123456789",digit) != c {
                digit += 1;
            }
            number = number * 10 + digit;
            nums[count as usize] = number;
        }
    }
    let mut low = vec![0; n as usize];
    let mut high = vec![0; n as usize];
    high[0] = count;
    let mut size = 1;
    let mut i = 0;
    while i < size {
        let first = low[i as usize];
        let last = high[i as usize];
        if first == last {
            left[i as usize] = first;
        } else {
            let mut split = first;
            for j in first..last {
                if ranks[j as usize] <= ranks[split as usize] {
                    split = j;
                }
            }
            left[i as usize] = split;
            right[i as usize] = size;
            low[size as usize] = first;
            high[size as usize] = split;
            low[(size+1) as usize] = split + 1;
            high[(size+1) as usize] = last;
            size += 2;
        }
        i += 1;
    }
    let mut terms = vec![0; n as usize];
    while size > 0 {
        size -= 1;
        let pos = size as usize;
        let key = left[pos] as usize;
        let child = right[pos];
        if child == 0 {
            terms[pos] = nums[key];
        } else {
            let op = tags[key];
            let a = terms[child as usize];
            let b = dens[child as usize];
            let x = terms[(child+1) as usize];
            let y = dens[(child+1) as usize];
            dens[pos] = b * y;
            if op == 1 {
                terms[pos] = a * y + b * x;
            } else if op == 2 {
                terms[pos] = a * y - b * x;
            } else if op == 3 {
                terms[pos] = a * x;
            } else {
                terms[pos] = a * y;
                dens[pos] = b * x;
            }
        }
    }
    let mut p = terms[0];
    let mut q = dens[0];
    if q < 0 {
        p = -p;
        q = -q;
    }
    let mut x = p;
    let mut y = q;
    if x < 0 {
        x = -x;
    }
    while y > 0 {
        let r = x % y;
        x = y;
        y = r;
    }
    if x == q {
        return format!("{}",p/x);
    }
    return format!("{}/{}",p/x,q/x);
}`,
});
