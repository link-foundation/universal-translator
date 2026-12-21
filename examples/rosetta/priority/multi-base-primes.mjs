// Recalculate each published winner's bases by trial division on the parsed
// integer. The search must match the entire list, including all ties.
const winners = [
  ['2'],
  ['21'],
  ['131', '551', '737'],
  ['1727', '5347'],
  ['30271'],
];
function prime(n) {
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) {
      return false;
    }
  }
  return n > 1;
}
function row(s) {
  const bases = [];
  for (let base = 2; base <= 36; base++) {
    if (
      [...s].every((d) => Number.parseInt(d, 36) < base) &&
      prime(Number.parseInt(s, base))
    ) {
      bases.push(base);
    }
  }
  return [s, bases.length, ...bases].join(' ');
}

// For a fixed last digit, bound the number of possible prime values before
// doing any trial division. For three or more digits the value exceeds 3.
// A common divisor of base and last digit rules out primality. At odd bases
// parity equals digit-sum parity. Modulo three, bases 1 and -1 use the sum
// and alternating sum. These give 2*3*3 classes with a suffix count at
// each base. No digit can exceed 36 minus the current record.
// Test the remaining bases against the product of primes through 13 before
// trial division up to sqrt(36**5) = 7776.
export const multiBasePrimes = {
  pageid: 13705,
  revision: 416534,
  name: 'multibase',
  inputs: winners.map((_, i) => [
    i + 1,
    Array.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
  ]),
  textLists: true,
  expected: winners.map((strings) => strings.map(row).join('\n')),
  javascript: `function multibase(width, alphabet) {
  let sieve = new Array(7800).fill(0);
  let primes = new Array(1200).fill(0);
  let length = 0;
  let wheel = new Array(30030).fill(0);
  for (let p = 2; p < 7800; p++) {
    if (sieve[p] === 0) {
      primes[length] = p;
      length += 1;
      let m = p * p;
      while (m < 7800) {
        sieve[m] = 1;
        m += p;
      }
      if (p <= 13) {
        let mark = 0;
        while (mark < 30030) {
          wheel[mark] = 1;
          mark += p;
        }
      }
    }
  }
  let possible = new Array(684).fill(0);
  let field = new Array(5).fill(0);
  let values = new Array(36).fill(0);
  let bases = new Array(36).fill(0);
  let best = 0;
  let out = "";
  let tail = 0;
  while (tail <= 36 - best && tail < 36) {
    let cap = 0;
    for (let kind = 0; kind < 18; kind++) {
      let left = 0;
      let base = 36;
      while (base >= 2) {
        let x = base;
        let y = tail;
        while (y > 0) {
          const z = x % y;
          x = y;
          y = z;
        }
        if (width <= 2 || (x === 1 && (base % 2 === 0 || kind % 2 !== 0) && (base % 3 !== 1 || Math.floor(kind / 2) % 3 !== 0) && (base % 3 !== 2 || kind >= 6))) {
          left += 1;
        }
        possible[kind * 38 + base] = left;
        if (left >= best && base - 1 > cap) {
          cap = base - 1;
        }
        base -= 1;
      }
    }
    field[0] = tail;
    if (width > 1) {
      field[width - 1] = 1;
    }
    while (field[width - 1] <= cap && tail <= cap) {
      const a = field[4];
      const b = field[3];
      const c = field[2];
      const d = field[1];
      const sum = a + b + c + d + tail;
      const alt = (sum + b + d) % 3;
      const key = (sum % 2 + 2 * (sum % 3) + 6 * alt) * 38;
      let high = tail;
      if (a > high) {
        high = a;
      }
      if (b > high) {
        high = b;
      }
      if (c > high) {
        high = c;
      }
      if (d > high) {
        high = d;
      }
      if (high < 1) {
        high = 1;
      }
      if (possible[key + high + 1] >= best) {
        let size = 0;
        let radix = high + 1;
        while (radix <= 36 && size + possible[key + radix] >= best) {
          if (possible[key + radix] > possible[key + radix + 1]) {
            const value = (((a * radix + b) * radix + c) * radix + d) * radix + tail;
            if (value > 1 && (value <= 13 || wheel[value % 30030] === 0)) {
              values[size] = value;
              bases[size] = radix;
              size += 1;
            }
          }
          radix += 1;
        }
        let count = 0;
        let i = 0;
        while (i < size && count + size - i >= best) {
          const number = values[i];
          let pos = 0;
          while (pos < length && primes[pos] * primes[pos] <= number && number % primes[pos] !== 0) {
            pos += 1;
          }
          if (pos === length || primes[pos] * primes[pos] > number) {
            bases[count] = bases[i];
            count += 1;
          }
          i += 1;
        }
        if (count >= best && count > 0) {
          if (count > best) {
            best = count;
            out = "";
            if (cap > 36 - best) {
              cap = 36 - best;
            }
          }
          if (out !== "") {
            out += "\\n";
          }
          let place = width - 1;
          while (place >= 0) {
            const digit = field[place];
            out = \`\${out}\${alphabet[digit]}\`;
            place -= 1;
          }
          out = \`\${out} \${count}\`;
          for (let j = 0; j < count; j++) {
            out = \`\${out} \${bases[j]}\`;
          }
        }
      }
      let cursor = 1;
      while (cursor < width && field[cursor] >= cap) {
        field[cursor] = 0;
        cursor += 1;
      }
      if (cursor === width) {
        break;
      }
      field[cursor] += 1;
    }
    tail += 1;
  }
  return out;
}`,
  python: `def multibase(width, alphabet):
    sieve = [0] * (7800)
    primes = [0] * (1200)
    length = 0
    wheel = [0] * (30030)
    for p in range(2, 7800):
        if sieve[p] == 0:
            primes[length] = p
            length += 1
            m = p * p
            while m < 7800:
                sieve[m] = 1
                m += p
            if p <= 13:
                mark = 0
                while mark < 30030:
                    wheel[mark] = 1
                    mark += p
    possible = [0] * (684)
    field = [0] * (5)
    values = [0] * (36)
    bases = [0] * (36)
    best = 0
    out = ""
    tail = 0
    while tail <= 36 - best and tail < 36:
        cap = 0
        for kind in range(0, 18):
            left = 0
            base = 36
            while base >= 2:
                x = base
                y = tail
                while y > 0:
                    z = x % y
                    x = y
                    y = z
                if width <= 2 or (x == 1 and (base % 2 == 0 or kind % 2 != 0) and (base % 3 != 1 or (kind // 2) % 3 != 0) and (base % 3 != 2 or kind >= 6)):
                    left += 1
                possible[kind * 38 + base] = left
                if left >= best and base - 1 > cap:
                    cap = base - 1
                base -= 1
        field[0] = tail
        if width > 1:
            field[width - 1] = 1
        while field[width - 1] <= cap and tail <= cap:
            a = field[4]
            b = field[3]
            c = field[2]
            d = field[1]
            sum = a + b + c + d + tail
            alt = (sum + b + d) % 3
            key = (sum % 2 + 2 * (sum % 3) + 6 * alt) * 38
            high = tail
            if a > high:
                high = a
            if b > high:
                high = b
            if c > high:
                high = c
            if d > high:
                high = d
            if high < 1:
                high = 1
            if possible[key + high + 1] >= best:
                size = 0
                radix = high + 1
                while radix <= 36 and size + possible[key + radix] >= best:
                    if possible[key + radix] > possible[key + radix + 1]:
                        value = (((a * radix + b) * radix + c) * radix + d) * radix + tail
                        if value > 1 and (value <= 13 or wheel[value % 30030] == 0):
                            values[size] = value
                            bases[size] = radix
                            size += 1
                    radix += 1
                count = 0
                i = 0
                while i < size and count + size - i >= best:
                    number = values[i]
                    pos = 0
                    while pos < length and primes[pos] * primes[pos] <= number and number % primes[pos] != 0:
                        pos += 1
                    if pos == length or primes[pos] * primes[pos] > number:
                        bases[count] = bases[i]
                        count += 1
                    i += 1
                if count >= best and count > 0:
                    if count > best:
                        best = count
                        out = ""
                        if cap > 36 - best:
                            cap = 36 - best
                    if out != "":
                        out += "\\n"
                    place = width - 1
                    while place >= 0:
                        digit = field[place]
                        out = f"{out}{alphabet[digit]}"
                        place -= 1
                    out = f"{out} {count}"
                    for j in range(0, count):
                        out = f"{out} {bases[j]}"
            cursor = 1
            while cursor < width and field[cursor] >= cap:
                field[cursor] = 0
                cursor += 1
            if cursor == width:
                break
            field[cursor] += 1
        tail += 1
    return out`,
  go: `func multibase(width int, alphabet []string) string {
  sieve := make([]int, 7800)
  primes := make([]int, 1200)
  length := 0
  wheel := make([]int, 30030)
  for p := 2; p < 7800; p++ {
    if sieve[p] == 0 {
      primes[length] = p
      length += 1
      m := p * p
      for m < 7800 {
        sieve[m] = 1
        m += p
      }
      if p <= 13 {
        mark := 0
        for mark < 30030 {
          wheel[mark] = 1
          mark += p
        }
      }
    }
  }
  possible := make([]int, 684)
  field := make([]int, 5)
  values := make([]int, 36)
  bases := make([]int, 36)
  best := 0
  out := ""
  tail := 0
  for tail <= 36 - best && tail < 36 {
    cap := 0
    for kind := 0; kind < 18; kind++ {
      left := 0
      base := 36
      for base >= 2 {
        x := base
        y := tail
        for y > 0 {
          z := x % y
          x = y
          y = z
        }
        if width <= 2 || (x == 1 && (base % 2 == 0 || kind % 2 != 0) && (base % 3 != 1 || (kind / 2) % 3 != 0) && (base % 3 != 2 || kind >= 6)) {
          left += 1
        }
        possible[kind * 38 + base] = left
        if left >= best && base - 1 > cap {
          cap = base - 1
        }
        base -= 1
      }
    }
    field[0] = tail
    if width > 1 {
      field[width - 1] = 1
    }
    for field[width - 1] <= cap && tail <= cap {
      a := field[4]
      b := field[3]
      c := field[2]
      d := field[1]
      sum := a + b + c + d + tail
      alt := (sum + b + d) % 3
      key := (sum % 2 + 2 * (sum % 3) + 6 * alt) * 38
      high := tail
      if a > high {
        high = a
      }
      if b > high {
        high = b
      }
      if c > high {
        high = c
      }
      if d > high {
        high = d
      }
      if high < 1 {
        high = 1
      }
      if possible[key + high + 1] >= best {
        size := 0
        radix := high + 1
        for radix <= 36 && size + possible[key + radix] >= best {
          if possible[key + radix] > possible[key + radix + 1] {
            value := (((a * radix + b) * radix + c) * radix + d) * radix + tail
            if value > 1 && (value <= 13 || wheel[value % 30030] == 0) {
              values[size] = value
              bases[size] = radix
              size += 1
            }
          }
          radix += 1
        }
        count := 0
        i := 0
        for i < size && count + size - i >= best {
          number := values[i]
          pos := 0
          for pos < length && primes[pos] * primes[pos] <= number && number % primes[pos] != 0 {
            pos += 1
          }
          if pos == length || primes[pos] * primes[pos] > number {
            bases[count] = bases[i]
            count += 1
          }
          i += 1
        }
        if count >= best && count > 0 {
          if count > best {
            best = count
            out = ""
            if cap > 36 - best {
              cap = 36 - best
            }
          }
          if out != "" {
            out += "\\n"
          }
          place := width - 1
          for place >= 0 {
            digit := field[place]
            out = fmt.Sprintf("%v%v", out, alphabet[digit])
            place -= 1
          }
          out = fmt.Sprintf("%v %v", out, count)
          for j := 0; j < count; j++ {
            out = fmt.Sprintf("%v %v", out, bases[j])
          }
        }
      }
      cursor := 1
      for cursor < width && field[cursor] >= cap {
        field[cursor] = 0
        cursor += 1
      }
      if cursor == width {
        break
      }
      field[cursor] += 1
    }
    tail += 1
  }
  return out
}`,
  rust: `fn multibase(width: i64, alphabet: Vec<String>) -> String {
  let mut sieve = vec![0; (7800) as usize];
  let mut primes = vec![0; (1200) as usize];
  let mut length = 0;
  let mut wheel = vec![0; (30030) as usize];
  for p in 2..7800 {
    if sieve[p as usize] == 0 {
      primes[length as usize] = p;
      length += 1;
      let mut m = p * p;
      while m < 7800 {
        sieve[m as usize] = 1;
        m += p;
      }
      if p <= 13 {
        let mut mark = 0;
        while mark < 30030 {
          wheel[mark as usize] = 1;
          mark += p;
        }
      }
    }
  }
  let mut possible = vec![0; (684) as usize];
  let mut field = vec![0; (5) as usize];
  let mut values = vec![0; (36) as usize];
  let mut bases = vec![0; (36) as usize];
  let mut best = 0;
  let mut out = String::from("");
  let mut tail = 0;
  while tail <= 36 - best && tail < 36 {
    let mut cap = 0;
    for kind in 0..18 {
      let mut left = 0;
      let mut base = 36;
      while base >= 2 {
        let mut x = base;
        let mut y = tail;
        while y > 0 {
          let z = x % y;
          x = y;
          y = z;
        }
        if width <= 2 || (x == 1 && (base % 2 == 0 || kind % 2 != 0) && (base % 3 != 1 || (kind / 2) % 3 != 0) && (base % 3 != 2 || kind >= 6)) {
          left += 1;
        }
        possible[(kind * 38 + base) as usize] = left;
        if left >= best && base - 1 > cap {
          cap = base - 1;
        }
        base -= 1;
      }
    }
    field[0] = tail;
    if width > 1 {
      field[(width - 1) as usize] = 1;
    }
    while field[(width - 1) as usize] <= cap && tail <= cap {
      let a = field[4];
      let b = field[3];
      let c = field[2];
      let d = field[1];
      let sum = a + b + c + d + tail;
      let alt = (sum + b + d) % 3;
      let key = (sum % 2 + 2 * (sum % 3) + 6 * alt) * 38;
      let mut high = tail;
      if a > high {
        high = a;
      }
      if b > high {
        high = b;
      }
      if c > high {
        high = c;
      }
      if d > high {
        high = d;
      }
      if high < 1 {
        high = 1;
      }
      if possible[(key + high + 1) as usize] >= best {
        let mut size = 0;
        let mut radix = high + 1;
        while radix <= 36 && size + possible[(key + radix) as usize] >= best {
          if possible[(key + radix) as usize] > possible[(key + radix + 1) as usize] {
            let value = (((a * radix + b) * radix + c) * radix + d) * radix + tail;
            if value > 1 && (value <= 13 || wheel[(value % 30030) as usize] == 0) {
              values[size as usize] = value;
              bases[size as usize] = radix;
              size += 1;
            }
          }
          radix += 1;
        }
        let mut count = 0;
        let mut i = 0;
        while i < size && count + size - i >= best {
          let number = values[i as usize];
          let mut pos = 0;
          while pos < length && primes[pos as usize] * primes[pos as usize] <= number && number % primes[pos as usize] != 0 {
            pos += 1;
          }
          if pos == length || primes[pos as usize] * primes[pos as usize] > number {
            bases[count as usize] = bases[i as usize];
            count += 1;
          }
          i += 1;
        }
        if count >= best && count > 0 {
          if count > best {
            best = count;
            out = String::from("");
            if cap > 36 - best {
              cap = 36 - best;
            }
          }
          if out != "" {
            out.push_str("\\n");
          }
          let mut place = width - 1;
          while place >= 0 {
            let digit = field[place as usize];
            out = format!("{}{}", out, alphabet[digit as usize]);
            place -= 1;
          }
          out = format!("{} {}", out, count);
          for j in 0..count {
            out = format!("{} {}", out, bases[j as usize]);
          }
        }
      }
      let mut cursor = 1;
      while cursor < width && field[cursor as usize] >= cap {
        field[cursor as usize] = 0;
        cursor += 1;
      }
      if cursor == width {
        break;
      }
      field[cursor as usize] += 1;
    }
    tail += 1;
  }
  return out;
}`,
};
