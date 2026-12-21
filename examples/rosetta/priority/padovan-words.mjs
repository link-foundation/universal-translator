// Compare the recurrence with floor(p^(n-1)/s + 1/2), keeping
// p=1.324717957245 and 1/(p*s)=0.722124418303 in two fractional
// groups of six decimal digits. The second mode expands A→B,
// B→C, C→AB. Check the first ten strings and lengths through 32
// against concatenation, and all 64 terms against floating point.
function expected([mode, length]) {
  const p = 1.324717957244746,
    s = 1.045356793252533;
  const words = ['A', 'B', 'C'];
  return Array.from({ length }, (_, i) => {
    const term = Math.floor(p ** (i - 1) / s + 0.5);
    if (mode === 0) {
      return String(term);
    }
    if (i >= 3) {
      words.push(words[i - 3] + words[i - 2]);
    }
    if (words[i].length !== term) {
      throw Error('Incorrect word size');
    }
    return i < 10 ? `${words[i]} ${term}` : String(term);
  }).join(' ');
}
const inputs = [
  [0, 20],
  [0, 64],
  [1, 32],
];
const task = {
  pageid: 13458,
  revision: 419901,
  inputs,
  expected: inputs.map(expected),
  name: `padovan`,
  javascript: `function padovan(mode, length) {
  let out = "";
  let a = 1;
  let b = 1;
  let c = 1;
  const unit = 1000000;
  let whole = 0;
  let mid = 722124;
  let low = 418303;
  const words = new Array(8192).fill(0);
  const nextWord = new Array(8192).fill(0);
  let size = 1;
  for (let n = 0; n < length; n++) {
    if (n > 0) {
      out += " ";
    }
    if (mode === 0) {
      const rounded = whole + Math.floor((mid + 500000) / unit);
      if (rounded !== a) {
        out += "mismatch";
      }
      const product = low * 957245;
      const second = mid * 957245 + low * 324717 + Math.floor(product / unit);
      const third = whole * 957245 + mid * 324717 + low + Math.floor(second / unit);
      const fourth = whole * 324717 + mid + Math.floor(third / unit);
      low = third % unit;
      mid = fourth % unit;
      whole += Math.floor(fourth / unit);
    } else {
      if (size !== a) {
        out += "mismatch";
      }
      if (n < 10) {
        for (let i = 0; i < size; i++) {
          if (words[i] === 0) {
            out += "A";
          }
          if (words[i] === 1) {
            out += "B";
          }
          if (words[i] === 2) {
            out += "C";
          }
        }
        out += " ";
      }
      if (n + 1 < length) {
        let used = 0;
        for (let j = 0; j < size; j++) {
          const symbol = words[j];
          if (symbol === 2) {
            nextWord[used] = 0;
            nextWord[used + 1] = 1;
            used += 2;
          } else {
            nextWord[used] = symbol + 1;
            used += 1;
          }
        }
        size = used;
        for (let k = 0; k < size; k++) {
          words[k] = nextWord[k];
        }
      }
    }
    out = \`\${out}\${a}\`;
    const nextTerm = a + b;
    a = b;
    b = c;
    c = nextTerm;
  }
  return out;
}`,
  python: `def padovan(mode, length):
    out = ""
    a = 1
    b = 1
    c = 1
    unit = 1000000
    whole = 0
    mid = 722124
    low = 418303
    words = [0] * (8192)
    nextWord = [0] * (8192)
    size = 1
    for n in range(0, length):
        if n > 0:
            out += " "
        if mode == 0:
            rounded = whole + (mid + 500000) // unit
            if rounded != a:
                out += "mismatch"
            product = low * 957245
            second = mid * 957245 + low * 324717 + product // unit
            third = whole * 957245 + mid * 324717 + low + second // unit
            fourth = whole * 324717 + mid + third // unit
            low = third % unit
            mid = fourth % unit
            whole += fourth // unit
        else:
            if size != a:
                out += "mismatch"
            if n < 10:
                for i in range(0, size):
                    if words[i] == 0:
                        out += "A"
                    if words[i] == 1:
                        out += "B"
                    if words[i] == 2:
                        out += "C"
                out += " "
            if n + 1 < length:
                used = 0
                for j in range(0, size):
                    symbol = words[j]
                    if symbol == 2:
                        nextWord[used] = 0
                        nextWord[used + 1] = 1
                        used += 2
                    else:
                        nextWord[used] = symbol + 1
                        used += 1
                size = used
                for k in range(0, size):
                    words[k] = nextWord[k]
        out = f"{out}{a}"
        nextTerm = a + b
        a = b
        b = c
        c = nextTerm
    return out`,
  go: `func padovan(mode int, length int) string {
  out := ""
  a := 1
  b := 1
  c := 1
  unit := 1000000
  whole := 0
  mid := 722124
  low := 418303
  words := make([]int, 8192)
  nextWord := make([]int, 8192)
  size := 1
  for n := 0; n < length; n++ {
    if n > 0 {
      out += " "
    }
    if mode == 0 {
      rounded := whole + (mid + 500000) / unit
      if rounded != a {
        out += "mismatch"
      }
      product := low * 957245
      second := mid * 957245 + low * 324717 + product / unit
      third := whole * 957245 + mid * 324717 + low + second / unit
      fourth := whole * 324717 + mid + third / unit
      low = third % unit
      mid = fourth % unit
      whole += fourth / unit
    } else {
      if size != a {
        out += "mismatch"
      }
      if n < 10 {
        for i := 0; i < size; i++ {
          if words[i] == 0 {
            out += "A"
          }
          if words[i] == 1 {
            out += "B"
          }
          if words[i] == 2 {
            out += "C"
          }
        }
        out += " "
      }
      if n + 1 < length {
        used := 0
        for j := 0; j < size; j++ {
          symbol := words[j]
          if symbol == 2 {
            nextWord[used] = 0
            nextWord[used + 1] = 1
            used += 2
          } else {
            nextWord[used] = symbol + 1
            used += 1
          }
        }
        size = used
        for k := 0; k < size; k++ {
          words[k] = nextWord[k]
        }
      }
    }
    out = fmt.Sprintf("%v%v", out, a)
    nextTerm := a + b
    a = b
    b = c
    c = nextTerm
  }
  return out
}`,
  rust: `fn padovan(mode: i64, length: i64) -> String {
  let mut out = String::new();
  let mut a = 1;
  let mut b = 1;
  let mut c = 1;
  let unit: i64 = 1000000;
  let mut whole = 0;
  let mut mid = 722124;
  let mut low = 418303;
  let mut words = vec![0; (8192) as usize];
  let mut nextWord = vec![0; (8192) as usize];
  let mut size = 1;
  for n in 0..length {
    if n > 0 {
      out.push_str(" ");
    }
    if mode == 0 {
      let rounded = whole + (mid + 500000) / unit;
      if rounded != a {
        out.push_str("mismatch");
      }
      let product = low * 957245;
      let second = mid * 957245 + low * 324717 + product / unit;
      let third = whole * 957245 + mid * 324717 + low + second / unit;
      let fourth = whole * 324717 + mid + third / unit;
      low = third % unit;
      mid = fourth % unit;
      whole += fourth / unit;
    } else {
      if size != a {
        out.push_str("mismatch");
      }
      if n < 10 {
        for i in 0..size {
          if words[(i) as usize] == 0 {
            out.push_str("A");
          }
          if words[(i) as usize] == 1 {
            out.push_str("B");
          }
          if words[(i) as usize] == 2 {
            out.push_str("C");
          }
        }
        out.push_str(" ");
      }
      if n + 1 < length {
        let mut used = 0;
        for j in 0..size {
          let symbol = words[(j) as usize];
          if symbol == 2 {
            nextWord[(used) as usize] = 0;
            nextWord[(used + 1) as usize] = 1;
            used += 2;
          } else {
            nextWord[(used) as usize] = symbol + 1;
            used += 1;
          }
        }
        size = used;
        for k in 0..size {
          words[(k) as usize] = nextWord[(k) as usize];
        }
      }
    }
    out = format!("{}{}", out, a);
    let nextTerm = a + b;
    a = b;
    b = c;
    c = nextTerm;
  }
  return out;
}`,
};
export const padovanWords = [task];
