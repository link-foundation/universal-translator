// Each line gives the first 50 members, the 10,000th (when reached)
// and the population below the limit. The binary case exercises exponent
// widths at 2, 4 and 5, including the convention for the number 1.
export const factorWidths = {
  pageid: 14351,
  revision: 417727,
  name: 'widths',
  inputs: [
    [33, 2],
    [1000000, 10],
    [1000000, 11],
  ],
  expected: [
    '4 6 10 12 14 15 18 20 22 24 26 28 30 13\n1 2 3 5 7 8 9 11 13 16 17 19 21 23 25 29 31 17\n27 32 2',
    '4 6 8 9 12 18 20 22 24 26 28 30 33 34 36 38 39 40 42 44 45 46 48 50 51 52 54 55 56 57 58 60 62 63 65 66 68 69 70 72 74 75 76 77 78 80 82 84 85 86 14346 831231\n1 2 3 5 7 10 11 13 14 15 16 17 19 21 23 25 27 29 31 32 35 37 41 43 47 49 53 59 61 64 67 71 73 79 81 83 89 97 101 103 105 106 107 109 111 112 113 115 118 119 33769 165645\n125 128 243 256 343 512 625 729 1024 1029 1215 1250 1280 1331 1369 1458 1536 1681 1701 1715 1792 1849 1875 2048 2187 2197 2209 2401 2560 2809 3125 3481 3584 3645 3721 4096 4374 4375 4489 4802 4913 5041 5103 5329 6241 6250 6561 6859 6889 7203 3123',
    '4 6 8 9 10 12 18 20 22 24 26 28 30 33 34 36 38 39 40 42 44 45 46 48 50 51 52 54 55 56 57 58 60 62 63 65 66 68 69 70 72 74 75 76 77 78 80 82 84 85 12890 795861\n1 2 3 5 7 11 13 14 15 16 17 19 21 23 25 27 29 31 32 35 37 41 43 47 49 53 59 61 64 67 71 73 79 81 83 89 97 101 103 107 109 113 121 122 123 127 129 131 133 134 33203 200710\n125 128 243 256 343 512 625 729 1024 1331 1369 1458 1536 1681 1701 1715 1792 1849 1875 2048 2187 2197 2209 2401 2560 2809 3072 3125 3481 3584 3645 3721 4096 4374 4375 4489 4802 4913 5041 5103 5120 5329 6241 6250 6561 6859 6889 7168 7203 7921 3428',
  ],
  javascript: `function widths(limit, base) {
  const size = new Array(limit).fill(0);
  size[1] = 1;
  let digits = 1;
  let boundary = base;
  const counts = [0,0,0];
  let wide = "";
  let same = "";
  let short = "";
  for (let n = 1; n < limit; n++) {
    if (n === boundary) {
      digits++;
      boundary *= base;
    }
    if (size[n] === 0) {
      for (let i = n; i < limit; i += n) size[i] += digits;
      let power = n;
      let threshold = base;
      let exponent = 1;
      while (power <= Math.trunc((limit - 1) / n)) {
        power *= n;
        exponent++;
        let extra = 0;
        if (exponent === 2) extra++;
        if (exponent === threshold) {
          extra++;
          threshold *= base;
        }
        if (extra > 0) {
          for (let j = power; j < limit; j += power) size[j] += extra;
        }
      }
    }
    let kind = 1;
    if (size[n] > digits) kind = 0;
    if (size[n] < digits) kind = 2;
    counts[kind] += 1;
    if (counts[kind] <= 50 || counts[kind] === 10000) {
      if (kind === 0) wide = \`\${wide}\${n} \`;
      if (kind === 1) same = \`\${same}\${n} \`;
      if (kind === 2) short = \`\${short}\${n} \`;
    }
  }
  const a = counts[0];
  const b = counts[1];
  const c = counts[2];
  return \`\${wide}\${a}\\n\${same}\${b}\\n\${short}\${c}\`;
}`,
  python: `def widths(limit, radix):
    lengths = [0] * limit
    lengths[1] = 1
    for p in range(2,limit):
        if lengths[p] == 0:
            width = 1
            rest = p // radix
            while rest > 0:
                width += 1
                rest = rest // radix
            for i in range(p,limit,p):
                lengths[i] += width
            square = p * p
            for j in range(square,limit,square):
                lengths[j] += 1
            exp = 1
            multiple = p
            bound = radix
            while multiple < limit:
                if exp == bound:
                    for m in range(multiple,limit,multiple):
                        lengths[m] += 1
                    bound *= radix
                exp += 1
                multiple *= p
    counts = [0,0,0]
    wasteful = ""
    equal = ""
    frugal = ""
    digits = 1
    place = radix
    for n in range(1,limit):
        if n == place:
            place *= radix
            digits += 1
        group = 1
        if lengths[n] < digits:
            group = 2
        if lengths[n] > digits:
            group = 0
        counts[group] += 1
        rank = counts[group]
        if rank < 51 or rank == 10000:
            if group == 0:
                wasteful = f"{wasteful}{n} "
            if group == 1:
                equal = f"{equal}{n} "
            if group == 2:
                frugal = f"{frugal}{n} "
    first = counts[0]
    second = counts[1]
    third = counts[2]
    return f"{wasteful}{first}\\n{equal}{second}\\n{frugal}{third}"`,
  go: `func widths(limit int, radix int) string {
    largest := make([]int, limit)
    digits := make([]int, limit)
    for p := 1; p < limit; p++ {
        digits[p] = digits[p/radix] + 1
        if p > 1 && largest[p] == 0 {
            for j := p; j < limit; j += p {
                largest[j] = p
            }
        }
    }
    a := ""
    b := ""
    c := ""
    totals := []int{0,0,0}
    for i := 1; i < limit; i++ {
        missing := digits[i]
        if i == 1 {
            missing = 0
        }
        x := i
        for x > 1 {
            d := largest[x]
            missing -= digits[d]
            k := 0
            for largest[x] == d {
                x = x / d
                k++
            }
            if k > 1 {
                missing -= digits[k]
            }
        }
        kind := 1
        if missing < 0 {
            kind = 0
        }
        if missing > 0 {
            kind = 2
        }
        totals[kind] += 1
        pos := totals[kind]
        if pos <= 50 || pos == 10000 {
            if kind == 0 {
                a = fmt.Sprintf("%v%v ",a,i)
            }
            if kind == 1 {
                b = fmt.Sprintf("%v%v ",b,i)
            }
            if kind == 2 {
                c = fmt.Sprintf("%v%v ",c,i)
            }
        }
    }
    n := totals[0]
    m := totals[1]
    r := totals[2]
    return fmt.Sprintf("%v%v\\n%v%v\\n%v%v",a,n,b,m,c,r)
}`,
  rust: `fn widths(limit: i64, base: i64) -> String {
    let mut factors = vec![0; limit as usize];
    let mut sizes = vec![0; limit as usize];
    let mut counts = vec![0,0,0];
    let mut long = String::new();
    let mut exact = String::new();
    let mut small = String::new();
    let mut width = 1;
    let mut next = base;
    for n in 1..limit {
        if n == next {
            width += 1;
            next *= base;
        }
        if n > 1 && factors[n as usize] == 0 {
            let mut j = n;
            while j < limit {
                if factors[j as usize] == 0 {
                    factors[j as usize] = n;
                }
                j += n;
            }
        }
        let mut length = 1;
        if n > 1 {
            let p = factors[n as usize];
            let mut value = n;
            let mut exponent = 0;
            while value % p == 0 {
                value /= p;
                exponent += 1;
            }
            length = sizes[value as usize];
            let mut factor = p;
            while factor > 0 {
                length += 1;
                factor /= base;
            }
            if exponent > 1 {
                while exponent > 0 {
                    length += 1;
                    exponent /= base;
                }
            }
            sizes[n as usize] = length;
        }
        let mut index = 1;
        if length > width {
            index = 0;
        }
        if length < width {
            index = 2;
        }
        counts[index as usize] += 1;
        let rank = counts[index as usize];
        if rank <= 50 || rank == 10000 {
            if index == 0 {
                long = format!("{}{} ",long,n);
            }
            if index == 1 {
                exact = format!("{}{} ",exact,n);
            }
            if index == 2 {
                small = format!("{}{} ",small,n);
            }
        }
    }
    let total = counts[0];
    let middle = counts[1];
    let last = counts[2];
    format!("{}{}\\n{}{}\\n{}{}",long,total,exact,middle,small,last)
}`,
};
