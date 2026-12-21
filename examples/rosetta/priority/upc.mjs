import { withText } from './strings.mjs';

// The reader can crop either quiet zone. Recreate the ten scans from
// their guard offsets, widths and binary readings in the pinned example.
const scans = [
  [
    9,
    '10100010110010011010001101110110111011011110101010110110010001001100110111001011001101110100101',
    7,
    '924773271019',
  ],
  [
    8,
    '10101000110001101011110100010110100011010001101010101110010111001100110111001010011101110010101',
    9,
    '403944441050',
  ],
  [
    9,
    '10100001010100111001000100001010010001000010101010110100011010001101000110001010111101110110101',
    9,
    '834999676706',
  ],
  [
    7,
    '10101100110110011000100100010010111001011001101010100011011001001110110110100010111101101000101',
    8,
    '939825158811',
  ],
  [
    9,
    '10101110110100011011011100110010110001000101101010111010011011001000010111010011011001000000101',
    10,
    'invalid',
  ],
  [
    10,
    '10100100010110011001000100010010110011001000101010101111010011001011110111101010011001011110101',
    9,
    '316313718717',
  ],
  [
    9,
    '10100100110011001010001101100010111011011000101010100100010001001001110101000011100101001000101',
    8,
    '214575875608',
  ],
  [
    8,
    '10101000010110011000100101100110011101000100101010111011011011101101110111011010011001110110101',
    9,
    '818778841813',
  ],
  [
    9,
    '10101110110001101010111101000110101111010111101010100010010111001000010111001010000101110010101',
    7,
    '706466743030',
  ],
  [
    8,
    '10101011110110001011110101000110110111011110101010100111010111001110010101110010000101001110101',
    9,
    '653483540435',
  ],
];
const cases = scans.map(([left, bits, right, expected]) => [
  ' '.repeat(left) +
    bits.replaceAll('1', '#').replaceAll('0', ' ') +
    ' '.repeat(right),
  expected,
]);

const pattern = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
function scan(digits) {
  const codes = [...digits].map((d) => pattern[Number(d)]);
  const left = codes.slice(0, 6).join('');
  const right = codes
    .slice(6)
    .join('')
    .replace(/[01]/gu, (bit) => (bit === '1' ? '0' : '1'));
  return `101${left}01010${right}101`.replaceAll('1', '#').replaceAll('0', ' ');
}
const zeros = scan('000000000000');
cases.push(
  [zeros, '000000000000'],
  [[...zeros].reverse().join(''), '000000000000'],
  [scan('000000000001'), 'invalid'],
  [zeros.slice(1), 'invalid'],
  [zeros.replace('# #', '###'), 'invalid'],
  [`${zeros.slice(0, 46)} ${zeros.slice(47)}`, 'invalid'],
  [`${zeros.slice(0, 18)}x${zeros.slice(19)}`, 'invalid'],
  ['', 'invalid'],
  ['   ', 'invalid']
);

export const upc = withText({
  pageid: 12646,
  revision: 418294,
  name: 'decode',
  inputs: cases.map(([line]) => [line]),
  expected: cases.map(([, digits]) => digits),
  javascript: `function decode(line) {
  const size = ut_scalar_length(line);
  let start = 0;
  let end = size;
  while (start < end && ut_scalar_at(line, start) === " ") start++;
  while (end > start && ut_scalar_at(line, end - 1) === " ") end--;
  if (end - start !== 95 || ut_scalar_slice(line,start,start+3) !== "# #" || ut_scalar_slice(line,start+45,start+50) !== " # # " || ut_scalar_slice(line,end-3,end) !== "# #") return "invalid";
  const values = [13,25,19,61,35,49,47,59,55,11];
  for (let side = 0; side < 2; side++) {
    let code = "";
    let sum = 0;
    for (let digit = 0; digit < 12; digit++) {
      let offset = 3 + digit * 7;
      if (digit >= 6) offset += 5;
      let value = 0;
      for (let i = 0; i < 7; i++) {
        let pos = start + offset + i;
        if (side === 1) pos = end - 1 - offset - i;
        const ch = ut_scalar_at(line,pos);
        if (ch !== " " && ch !== "#") return "invalid";
        value = value * 2;
        if (ch === "#") value++;
      }
      if (digit >= 6) value = 127 - value;
      let d = 0;
      while (d < 10 && values[d] !== value) d++;
      if (d < 10) {
        sum += d * (3 - 2 * (digit % 2));
        code = \`\${code}\${d}\`;
      }
    }
    if (ut_scalar_length(code) === 12 && sum % 10 === 0) return code;
  }
  return "invalid";
}`,
  python: `def decode(row):
    pos = 0
    width = ut_scalar_length(row)
    while pos < width and ut_scalar_at(row,pos) == " ":
        pos += 1
    while width > pos and ut_scalar_at(row,width-1) == " ":
        width -= 1
    if width - pos != 95:
        return "invalid"
    if ut_scalar_slice(row,pos,pos+3) != "# #" or ut_scalar_slice(row,width-3,width) != "# #" or ut_scalar_slice(row,pos+45,pos+50) != " # # ":
        return "invalid"
    codes = [13,25,19,61,35,49,47,59,55,11]
    for reverse in range(2):
        digits = ""
        checksum = 0
        weight = 3
        cursor = pos + 3
        for i in range(12):
            if i == 6:
                cursor += 5
            bits = 0
            for j in range(7):
                column = cursor
                if reverse == 1:
                    column = width - 1 - (cursor - pos)
                ch = ut_scalar_at(row,column)
                if ch != "#" and ch != " ":
                    return "invalid"
                bits *= 2
                if (i < 6 and ch == "#") or (i >= 6 and ch == " "):
                    bits += 1
                cursor += 1
            d = 9
            while d >= 0 and codes[d] != bits:
                d -= 1
            if d >= 0:
                digits = f"{digits}{d}"
                checksum += weight * d
            weight = 4 - weight
        if ut_scalar_length(digits) == 12 and checksum % 10 == 0:
            return digits
    return "invalid"`,
  go: `func decode(text string) string {
    start := 0
    stop := ut_scalar_length(text)
    for start < stop && ut_scalar_at(text,start) == " " {
        start++
    }
    for stop > start && ut_scalar_at(text,stop-1) == " " {
        stop--
    }
    if stop - start != 95 || ut_scalar_slice(text,start,start+3) != "# #" || ut_scalar_slice(text,stop-3,stop) != "# #" || ut_scalar_slice(text,start+45,start+50) != " # # " {
        return "invalid"
    }
    patterns := []int{13,25,19,61,35,49,47,59,55,11}
    for pass := 0; pass < 2; pass++ {
        cursor := start+3
        delta := 1
        if pass == 1 {
            cursor = stop-4
            delta = -1
        }
        total := 0
        result := ""
        for part := 0; part < 2; part++ {
            for j := 0; j < 6; j++ {
                word := 0
                for bit := 0; bit < 7; bit++ {
                    mark := ut_scalar_at(text,cursor)
                    if mark != " " && mark != "#" {
                        return "invalid"
                    }
                    word *= 2
                    if mark == "#" {
                        word++
                    }
                    cursor += delta
                }
                if part == 1 {
                    word = 127 - word
                }
                for v := 0; v < 10; v++ {
                    if patterns[v] == word {
                        total += v
                        if j % 2 == 0 {
                            total += v * 2
                        }
                        result = fmt.Sprintf("%v%v",result,v)
                    }
                }
            }
            cursor += 5 * delta
        }
        if ut_scalar_length(result) == 12 && total % 10 == 0 {
            return result
        }
    }
    return "invalid"
}`,
  rust: `fn decode(scan: &str) -> String {
    let mut lo = 0;
    let mut hi = ut_scalar_length(scan);
    while lo < hi && ut_scalar_at(scan,lo) == " " {
        lo += 1;
    }
    while hi > lo && ut_scalar_at(scan,hi - 1) == " " {
        hi -= 1;
    }
    if hi - lo != 95 || ut_scalar_slice(scan,lo,lo+3) != "# #" || ut_scalar_slice(scan,hi-3,hi) != "# #" || ut_scalar_slice(scan,lo+45,lo+50) != " # # " {
        return String::from("invalid");
    }
    let table = vec![13,25,19,61,35,49,47,59,55,11];
    for direction in 0..2 {
        let mut out = String::new();
        let mut check = 0;
        for i in 0..12 {
            let mut end = 9 + 7 * i;
            if i >= 6 {
                end += 5;
            }
            let mut mask = 1;
            let mut encoded = 0;
            for k in 0..7 {
                let mut index = lo + end - k;
                if direction == 1 {
                    index = hi - 1 - end + k;
                }
                let ch = ut_scalar_at(scan,index);
                if ch != "#" && ch != " " {
                    return String::from("invalid");
                }
                if ch == "#" {
                    encoded += mask;
                }
                mask *= 2;
            }
            if i >= 6 {
                encoded = 127 - encoded;
            }
            let mut digit = 0;
            while digit < 10 && table[digit as usize] != encoded {
                digit += 1;
            }
            if digit < 10 {
                check += digit * (3 - 2 * (i % 2));
                out = format!("{}{}",out,digit);
            }
        }
        if ut_scalar_length(&out) == 12 && check % 10 == 0 {
            return out;
        }
    }
    String::from("invalid")
}`,
});
