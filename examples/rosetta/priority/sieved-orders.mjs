// Undo each previous sieve step in reverse order. A block of L-1
// survivors occupies L original slots with the first slot removed.
function ludics(n) {
  const values = [1];
  while (values.length < n) {
    let index = 0;
    for (let i = values.length - 1; i >= 1; i--) {
      index += 1 + Math.floor(index / (values[i] - 1));
    }
    values.push(index + 2);
  }
  return values;
}
const entries = ludics(2005);
const triples = entries
  .filter(
    (x) => x + 6 < 250 && entries.includes(x + 2) && entries.includes(x + 6)
  )
  .flatMap((x) => [x, x + 2, x + 6]);
const ludic = {
  pageid: 10013,
  revision: 419087,
  inputs: [
    [1, 25, 0, 256],
    [2000, 2005, 0, 32768],
    [1, 1000, 1, 1000],
    [1, 249, 2, 249],
  ],
  expected: [
    entries.slice(0, 25).join(' '),
    entries.slice(1999).join(' '),
    String(entries.filter((x) => x <= 1000).length),
    triples.join(' '),
  ],
  name: `ludic`,
  javascript: `function ludic(first, last, mode, limit) {
  const values = new Array(limit).fill(0);
  for (let i = 0; i < limit; i++) {
    values[i] = i + 1;
  }
  let size = limit;
  let index = 1;
  while (index < size && values[index] < size - index) {
    const stride = values[index];
    let write = index + 1;
    let next = index + stride;
    let read = index + 1;
    while (read < size) {
      if (read === next) {
        next += stride;
      } else {
        values[write] = values[read];
        write += 1;
      }
      read += 1;
    }
    size = write;
    index += 1;
  }
  let out = "";
  if (mode === 0) {
    for (let j = first - 1; j < last; j++) {
      if (j >= first) {
        out += " ";
      }
      const term = values[j];
      out = \`\${out}\${term}\`;
    }
  } else {
    if (mode === 1) {
      out = \`\${out}\${size}\`;
    } else {
      const present = new Array(limit + 1).fill(0);
      for (let k = 0; k < size; k++) {
        const value = values[k];
        present[value] = 1;
      }
      for (let x = 1; x < last - 5; x++) {
        if (present[x] === 1 && present[x + 2] === 1 && present[x + 6] === 1) {
          if (out !== "") {
            out += " ";
          }
          const y = x + 2;
          const z = x + 6;
          out = \`\${out}\${x}\`;
          out += " ";
          out = \`\${out}\${y}\`;
          out += " ";
          out = \`\${out}\${z}\`;
        }
      }
    }
  }
  return out;
}`,
  python: `def ludic(first, last, mode, limit):
    values = [0] * (limit)
    for i in range(0, limit):
        values[i] = i + 1
    size = limit
    index = 1
    while index < size and values[index] < size - index:
        stride = values[index]
        write = index + 1
        next = index + stride
        read = index + 1
        while read < size:
            if read == next:
                next += stride
            else:
                values[write] = values[read]
                write += 1
            read += 1
        size = write
        index += 1
    out = ""
    if mode == 0:
        for j in range(first - 1, last):
            if j >= first:
                out += " "
            term = values[j]
            out = f"{out}{term}"
    else:
        if mode == 1:
            out = f"{out}{size}"
        else:
            present = [0] * (limit + 1)
            for k in range(0, size):
                value = values[k]
                present[value] = 1
            for x in range(1, last - 5):
                if present[x] == 1 and present[x + 2] == 1 and present[x + 6] == 1:
                    if out != "":
                        out += " "
                    y = x + 2
                    z = x + 6
                    out = f"{out}{x}"
                    out += " "
                    out = f"{out}{y}"
                    out += " "
                    out = f"{out}{z}"
    return out`,
  go: `func ludic(first int, last int, mode int, limit int) string {
  values := make([]int, limit)
  for i := 0; i < limit; i++ {
    values[i] = i + 1
  }
  size := limit
  index := 1
  for index < size && values[index] < size - index {
    stride := values[index]
    write := index + 1
    next := index + stride
    read := index + 1
    for read < size {
      if read == next {
        next += stride
      } else {
        values[write] = values[read]
        write += 1
      }
      read += 1
    }
    size = write
    index += 1
  }
  out := ""
  if mode == 0 {
    for j := first - 1; j < last; j++ {
      if j >= first {
        out += " "
      }
      term := values[j]
      out = fmt.Sprintf("%v%v", out, term)
    }
  } else {
    if mode == 1 {
      out = fmt.Sprintf("%v%v", out, size)
    } else {
      present := make([]int, limit + 1)
      for k := 0; k < size; k++ {
        value := values[k]
        present[value] = 1
      }
      for x := 1; x < last - 5; x++ {
        if present[x] == 1 && present[x + 2] == 1 && present[x + 6] == 1 {
          if out != "" {
            out += " "
          }
          y := x + 2
          z := x + 6
          out = fmt.Sprintf("%v%v", out, x)
          out += " "
          out = fmt.Sprintf("%v%v", out, y)
          out += " "
          out = fmt.Sprintf("%v%v", out, z)
        }
      }
    }
  }
  return out
}`,
  rust: `fn ludic(first: i64, last: i64, mode: i64, limit: i64) -> String {
  let mut values = vec![0; (limit) as usize];
  for i in 0..limit {
    values[(i) as usize] = i + 1;
  }
  let mut size = limit;
  let mut index = 1;
  while index < size && values[(index) as usize] < size - index {
    let stride = values[(index) as usize];
    let mut write = index + 1;
    let mut next = index + stride;
    let mut read = index + 1;
    while read < size {
      if read == next {
        next += stride;
      } else {
        values[(write) as usize] = values[(read) as usize];
        write += 1;
      }
      read += 1;
    }
    size = write;
    index += 1;
  }
  let mut out = String::new();
  if mode == 0 {
    for j in first - 1..last {
      if j >= first {
        out.push_str(" ");
      }
      let term = values[(j) as usize];
      out = format!("{}{}", out, term);
    }
  } else {
    if mode == 1 {
      out = format!("{}{}", out, size);
    } else {
      let mut present = vec![0; (limit + 1) as usize];
      for k in 0..size {
        let value = values[(k) as usize];
        present[(value) as usize] = 1;
      }
      for x in 1..last - 5 {
        if present[(x) as usize] == 1 && present[(x + 2) as usize] == 1 && present[(x + 6) as usize] == 1 {
          if out != "" {
            out.push_str(" ");
          }
          let y = x + 2;
          let z = x + 6;
          out = format!("{}{}", out, x);
          out.push_str(" ");
          out = format!("{}{}", out, y);
          out.push_str(" ");
          out = format!("{}{}", out, z);
        }
      }
    }
  }
  return out;
}`,
};
// Enumerate exponent tuples to check the four-way merge. The ninth
// decimal decade ends below 10^9. Compare before multiplying to keep
// every candidate representable by a signed 32-bit integer.
const smooth = [];
function enumerate(n, i) {
  if (i === 4) {
    smooth.push(n);
    return;
  }
  for (let x = n; x < 1e9; x *= [2, 3, 5, 7][i]) {
    enumerate(x, i + 1);
  }
}
enumerate(1, 0);
smooth.sort((a, b) => a - b);
const widths = Array.from({ length: 9 }, (_, i) => 10 ** i);
const humble = {
  pageid: 12509,
  revision: 418654,
  inputs: [[1, 50], ...widths.map((n) => [n, 0])],
  expected: [
    smooth.slice(0, 50).join(' '),
    ...widths.map((n) =>
      String(smooth.filter((x) => x >= n && x < 10 * n).length)
    ),
  ],
  name: `humble`,
  javascript: `function humble(low, terms) {
  const primes = new Array(4).fill(0);
  primes[0] = 2;
  primes[1] = 3;
  primes[2] = 5;
  primes[3] = 7;
  const indices = new Array(4).fill(0);
  const values = new Array(8192).fill(0);
  values[0] = 1;
  let high = low * 10;
  if (terms > 0) {
    high = 1000000000;
  }
  let size = 1;
  let count = 0;
  let value = 1;
  let out = "";
  while (value < high && (terms === 0 || size <= terms)) {
    if (value >= low) {
      count += 1;
    }
    if (terms > 0) {
      if (size > 1) {
        out += " ";
      }
      out = \`\${out}\${value}\`;
    }
    let next = high;
    for (let i = 0; i < 4; i++) {
      const p = primes[i];
      let k = indices[i];
      const cutoff = Math.floor(value / p);
      while (values[k] <= cutoff) {
        k += 1;
      }
      indices[i] = k;
      if (values[k] <= Math.floor(high / p)) {
        const candidate = values[k] * p;
        if (candidate < next) {
          next = candidate;
        }
      }
    }
    value = next;
    values[size] = value;
    size += 1;
  }
  if (terms === 0) {
    out = \`\${out}\${count}\`;
  }
  return out;
}`,
  python: `def humble(low, terms):
    primes = [0] * (4)
    primes[0] = 2
    primes[1] = 3
    primes[2] = 5
    primes[3] = 7
    indices = [0] * (4)
    values = [0] * (8192)
    values[0] = 1
    high = low * 10
    if terms > 0:
        high = 1000000000
    size = 1
    count = 0
    value = 1
    out = ""
    while value < high and (terms == 0 or size <= terms):
        if value >= low:
            count += 1
        if terms > 0:
            if size > 1:
                out += " "
            out = f"{out}{value}"
        next = high
        for i in range(0, 4):
            p = primes[i]
            k = indices[i]
            cutoff = value // p
            while values[k] <= cutoff:
                k += 1
            indices[i] = k
            if values[k] <= high // p:
                candidate = values[k] * p
                if candidate < next:
                    next = candidate
        value = next
        values[size] = value
        size += 1
    if terms == 0:
        out = f"{out}{count}"
    return out`,
  go: `func humble(low int, terms int) string {
  primes := make([]int, 4)
  primes[0] = 2
  primes[1] = 3
  primes[2] = 5
  primes[3] = 7
  indices := make([]int, 4)
  values := make([]int, 8192)
  values[0] = 1
  high := low * 10
  if terms > 0 {
    high = 1000000000
  }
  size := 1
  count := 0
  value := 1
  out := ""
  for value < high && (terms == 0 || size <= terms) {
    if value >= low {
      count += 1
    }
    if terms > 0 {
      if size > 1 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, value)
    }
    next := high
    for i := 0; i < 4; i++ {
      p := primes[i]
      k := indices[i]
      cutoff := value / p
      for values[k] <= cutoff {
        k += 1
      }
      indices[i] = k
      if values[k] <= high / p {
        candidate := values[k] * p
        if candidate < next {
          next = candidate
        }
      }
    }
    value = next
    values[size] = value
    size += 1
  }
  if terms == 0 {
    out = fmt.Sprintf("%v%v", out, count)
  }
  return out
}`,
  rust: `fn humble(low: i64, terms: i64) -> String {
  let mut primes = vec![0; (4) as usize];
  primes[(0) as usize] = 2;
  primes[(1) as usize] = 3;
  primes[(2) as usize] = 5;
  primes[(3) as usize] = 7;
  let mut indices = vec![0; (4) as usize];
  let mut values = vec![0; (8192) as usize];
  values[(0) as usize] = 1;
  let mut high = low * 10;
  if terms > 0 {
    high = 1000000000;
  }
  let mut size = 1;
  let mut count = 0;
  let mut value = 1;
  let mut out = String::new();
  while value < high && (terms == 0 || size <= terms) {
    if value >= low {
      count += 1;
    }
    if terms > 0 {
      if size > 1 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, value);
    }
    let mut next = high;
    for i in 0..4 {
      let p = primes[(i) as usize];
      let mut k = indices[(i) as usize];
      let cutoff = value / p;
      while values[(k) as usize] <= cutoff {
        k += 1;
      }
      indices[(i) as usize] = k;
      if values[(k) as usize] <= high / p {
        let candidate = values[(k) as usize] * p;
        if candidate < next {
          next = candidate;
        }
      }
    }
    value = next;
    values[(size) as usize] = value;
    size += 1;
  }
  if terms == 0 {
    out = format!("{}{}", out, count);
  }
  return out;
}`,
};
export const sievedOrders = [ludic, humble];
