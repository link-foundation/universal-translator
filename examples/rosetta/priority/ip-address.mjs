import { withText } from './strings.mjs';

// Each input is a well-formed address. A dash means no port, distinct
// from the valid port number zero. Keep the 128 bits as hex digits.
const cases = [
  ['127.0.0.1', 'IPv4 7F000001 -'],
  ['127.0.0.1:80', 'IPv4 7F000001 80'],
  ['::1', 'IPv6 1 -'],
  ['[::1]:80', 'IPv6 1 80'],
  ['2605:2700:0:3::4713:93e3', 'IPv6 260527000000000300000000471393E3 -'],
  ['[2605:2700:0:3::4713:93e3]:80', 'IPv6 260527000000000300000000471393E3 80'],
  ['::ffff:127.0.0.1', 'IPv6 FFFF7F000001 -'],
  ['[::FfFf:192.0.2.1]:443', 'IPv6 FFFFC0000201 443'],
  ['0.0.0.0:0', 'IPv4 0 0'],
  ['255.255.255.255:65535', 'IPv4 FFFFFFFF 65535'],
  ['::', 'IPv6 0 -'],
  ['[2001:DB8::]:0', 'IPv6 20010DB8000000000000000000000000 0'],
  ['0:0:0:0:0:0:0:1', 'IPv6 1 -'],
  [
    'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
    'IPv6 FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF -',
  ],
  ['2001:db8:0:0:0:1:192.0.2.128', 'IPv6 20010DB80000000000000001C0000280 -'],
];

export const ipAddress = withText({
  pageid: 7853,
  revision: 418672,
  name: 'endpoint',
  inputs: cases.map(([s]) => [s]),
  expected: cases.map(([, result]) => result),
  javascript: `function endpoint(raw) {
  const size = ut_scalar_length(raw);
  let stop = size;
  let start = 0;
  let first = size;
  let dot = size;
  for (let j = 0; j < size; j++) {
    const ch = ut_scalar_at(raw,j);
    if (ch === "[") start = 1;
    if (ch === "]") stop = j;
    if (ch === ":" && j < first) first = j;
    if (ch === "." && j < dot) dot = j;
  }
  let family = "IPv6";
  if (dot < first) {
    family = "IPv4";
    stop = first;
  }
  let port = "-";
  if (stop + start + 1 < size) port = ut_scalar_slice(raw,stop+start+1,size);
  const alphabet = "0123456789ABCDEFabcdef";
  let prefix = "";
  let digits = "";
  let i = start;
  while (i < stop) {
    if (ut_scalar_at(raw,i) === ":") {
      if (i > start && ut_scalar_at(raw,i-1) === ":") {
        prefix = digits;
        digits = "";
      }
      i++;
    } else {
      let number = 0;
      let decimal = 0;
      while (i < stop && ut_scalar_at(raw,i) !== ":" && ut_scalar_at(raw,i) !== ".") {
        const letter = ut_scalar_at(raw,i);
        let rank = 0;
        while (rank < 22 && ut_scalar_at(alphabet,rank) !== letter) rank++;
        if (rank > 15) rank -= 6;
        number = number * 16 + rank;
        decimal = decimal * 10 + rank;
        i++;
      }
      let weight = 4096;
      if (dot < stop && i >= dot) {
        number = decimal;
        weight = 16;
        i++;
      }
      while (weight > 0) {
        digits += ut_scalar_at(alphabet,Math.trunc(number / weight) % 16);
        weight = Math.trunc(weight / 16);
      }
    }
  }
  if (family === "IPv6") {
    while (ut_scalar_length(prefix) + ut_scalar_length(digits) < 32) prefix += "0";
  }
  prefix += digits;
  const length = ut_scalar_length(prefix);
  let offset = 0;
  while (offset < length - 1 && ut_scalar_at(prefix,offset) === "0") offset++;
  const hex = ut_scalar_slice(prefix,offset,length);
  return \`\${family} \${hex} \${port}\`;
}`,
  python: `def endpoint(text):
    end = ut_scalar_length(text)
    limit = end
    begin = 0
    count = 0
    bar = 0
    for j in range(end):
        c = ut_scalar_at(text,j)
        if c == ":":
            count += 1
            bar = j
        if c == "]":
            limit = j
            begin = 1
    family = "IPv6"
    if count < 2:
        family = "IPv4"
        if count == 1:
            limit = bar
    port = "-"
    if bar >= limit:
        port = ut_scalar_slice(text,bar + 1,end)
    values = "0123456789abcdefABCDEF"
    digits = "0123456789ABCDEF"
    left = ""
    right = ""
    boundary = limit
    decimal = 0
    k = limit - 1
    while k >= begin - 1:
        ch = ":"
        if k >= begin:
            ch = ut_scalar_at(text,k)
        if ch == ":" or ch == ".":
            if ch == ".":
                decimal = 1
            if boundary > k + 1:
                result = 0
                for p in range(k + 1,boundary):
                    symbol = ut_scalar_at(text,p)
                    d = 0
                    while d < 22 and ut_scalar_at(values,d) != symbol:
                        d += 1
                    if d >= 16:
                        d -= 6
                    result = result * (16 - decimal * 6) + d
                for b in range(4 - 2 * decimal):
                    nibble = ut_scalar_at(digits,result % 16)
                    left = f"{nibble}{left}"
                    result //= 16
            else:
                if k >= begin and k + 1 < limit:
                    right = left
                    left = ""
            if ch == ":":
                decimal = 0
            boundary = k
        k -= 1
    if family == "IPv4":
        right = left
        left = ""
    while ut_scalar_length(left) + ut_scalar_length(right) < 32:
        left += "0"
    left += right
    skip = 0
    while skip < 31 and ut_scalar_at(left,skip) == "0":
        skip += 1
    address = ut_scalar_slice(left,skip,32)
    return f"{family} {address} {port}"`,
  go: `func endpoint(s string) string {
    n := ut_scalar_length(s)
    stop := n
    start := 0
    colons := 0
    finalColon := -1
    for i := 0; i < n; i++ {
        symbol := ut_scalar_at(s,i)
        if symbol == ":" {
            colons++
            finalColon = i
        }
        if symbol == "]" {
            start = 1
            stop = i
        }
    }
    space := "IPv6"
    if colons < 2 {
        space = "IPv4"
        if colons == 1 {
            stop = finalColon
        }
    }
    service := "-"
    if finalColon >= stop {
        service = ut_scalar_slice(s,finalColon+1,n)
    }
    alphabet := "0123456789ABCDEFabcdef"
    bytes := make([]int,16)
    used := 0
    gap := 0
    base := 16
    from := start
    for end := start; end <= stop; end++ {
        c := ":"
        if end < stop {
            c = ut_scalar_at(s,end)
        }
        if c == ":" || c == "." {
            if c == "." {
                base = 10
            }
            if end > from {
                v := 0
                for at := from; at < end; at++ {
                    key := ut_scalar_at(s,at)
                    d := 0
                    for d < 22 && ut_scalar_at(alphabet,d) != key {
                        d++
                    }
                    if d >= 16 {
                        d -= 6
                    }
                    v = v * base + d
                }
                if base == 16 {
                    bytes[used] = v / 256
                    used++
                }
                bytes[used] = v % 256
                used++
            } else {
                gap = used
            }
            from = end + 1
        }
    }
    out := ""
    for j := 0; j < 16; j++ {
        octet := 0
        if j < gap {
            octet = bytes[j]
        } else if j >= gap + 16 - used {
            octet = bytes[j + used - 16]
        }
        if octet >= 16 || out != "" {
            out += ut_scalar_at(alphabet,octet/16)
        }
        if octet != 0 || out != "" || j == 15 {
            out += ut_scalar_at(alphabet,octet%16)
        }
    }
    return fmt.Sprintf("%v %v %v",space,out,service)
}`,
  rust: `fn endpoint(s: &str) -> String {
    let n = ut_scalar_length(s);
    let mut i = 0;
    let mut end = n;
    let mut first = n;
    let mut period = n;
    let mut port = String::from("-");
    for p in 0..n {
        let c = ut_scalar_at(s,p);
        if c == "[" {
            i = 1;
        } else if c == "]" {
            end = p;
            if p + 2 < n {
                port = ut_scalar_slice(s,p+2,n);
            }
        } else if c == ":" && first == n {
            first = p;
        } else if c == "." && period == n {
            period = p;
        }
    }
    let mut kind = String::from("IPv6");
    let mut needed = 32;
    if period < first {
        kind = String::from("IPv4");
        needed = 8;
        if first < n {
            end = first;
            port = ut_scalar_slice(s,first+1,n);
        }
    }
    let symbols = "0123456789ABCDEFabcdef";
    let mut parts = String::new();
    let mut gap = 0;
    let mut hex = 0;
    let mut dec = 0;
    let mut used = 0;
    while i <= end {
        let mut ch = String::from(":");
        if i < end {
            ch = ut_scalar_at(s,i);
        }
        if ch == ":" || ch == "." {
            if used == 0 {
                gap = ut_scalar_length(&parts);
            } else if period < end && i >= period {
                parts += &ut_scalar_at(symbols,dec / 16);
                parts += &ut_scalar_at(symbols,dec % 16);
            } else {
                parts += &ut_scalar_at(symbols,hex / 4096);
                parts += &ut_scalar_at(symbols,hex / 256 % 16);
                parts += &ut_scalar_at(symbols,hex / 16 % 16);
                parts += &ut_scalar_at(symbols,hex % 16);
            }
            hex = 0;
            dec = 0;
            used = 0;
        } else {
            let mut d = 0;
            while d < 22 && ut_scalar_at(symbols,d) != ch {
                d += 1;
            }
            if d >= 16 {
                d -= 6;
            }
            hex = hex * 16 + d;
            dec = dec * 10 + d;
            used += 1;
        }
        i += 1;
    }
    let mut address = String::new();
    let width = ut_scalar_length(&parts);
    for j in 0..needed {
        let mut digit = String::from("0");
        if j < gap {
            digit = ut_scalar_at(&parts,j);
        } else if j >= gap + needed - width {
            digit = ut_scalar_at(&parts,j + width - needed);
        }
        if digit != "0" || address != "" || j == needed - 1 {
            address += &digit;
        }
    }
    return format!("{} {} {}",kind,address,port);
}`,
});
