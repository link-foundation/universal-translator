import { withText } from './strings.mjs';

// The pinned example uses the GB layout. Check the four bank letters
// and 14 digits even when a malformed BBAN has a valid remainder.
const example = 'GB82 WEST 1234 5698 7654 32';
const compact = example.replaceAll(' ', '');
function decimal(text) {
  return BigInt(text.replace(/[A-Z]/gu, (ch) => String(parseInt(ch, 36))));
}
function withCheck(bban) {
  const check = 98n - (decimal(`${bban}GB00`) % 97n);
  return `GB${String(check).padStart(2, '0')}${bban}`;
}
const cases = [
  example,
  compact,
  ...[...compact].map(
    (c, i) =>
      compact.slice(0, i) + (c === '0' ? '1' : '0') + compact.slice(i + 1)
  ),
  withCheck('AAAA00000000000000'),
  withCheck('ZZZZ99999999999999'),
  withCheck('AAA100000000000000'),
  withCheck('AAAA0000000000000B'),
  withCheck('WEST1234569876543'),
  withCheck('WEST123456987654321'),
  compact.toLowerCase(),
  compact.replace('T', '🐝'),
  '',
];

function valid(value) {
  const code = value.replaceAll(' ', '');
  if (!/^GB[0-9]{2}[A-Z]{4}[0-9]{14}$/u.test(code)) {
    return 0;
  }
  return Number(code === withCheck(code.slice(4)));
}

export const iban = withText({
  pageid: 9399,
  revision: 415879,
  name: 'iban',
  predicates: true,
  inputs: cases.map((s) => [s]),
  expected: cases.map(valid),
  javascript: `function iban(value) {
  const symbols = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let prefix = 0;
  let remainder = 0;
  let pos = 0;
  const length = ut_scalar_length(value);
  for (let i = 0; i < length; i++) {
    const ch = ut_scalar_at(value,i);
    if (ch !== " ") {
      if ((pos === 0 && ch !== "G") || (pos === 1 && ch !== "B")) return false;
      let rank = 0;
      while (rank < 36 && ut_scalar_at(symbols,rank) !== ch) rank++;
      if (rank === 36) return false;
      if (pos >= 2 && pos < 4) {
        if (rank > 9) return false;
        prefix = prefix * 10 + rank;
      }
      if (pos >= 4 && pos < 8) {
        if (rank < 10) return false;
        remainder = (remainder * 100 + rank) % 97;
      }
      if (pos >= 8) {
        if (rank > 9) return false;
        remainder = (remainder * 10 + rank) % 97;
      }
      pos++;
    }
  }
  if (pos !== 22 || prefix < 2 || prefix > 98) return false;
  return (remainder * 1000000 + 161100 + prefix) % 97 === 1;
}`,
  python: `def iban(text):
    code = ""
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text,i)
        if c != " ":
            code += c
    if ut_scalar_length(code) != 22 or ut_scalar_slice(code,0,2) != "GB":
        return False
    alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    total = 0
    check = 0
    for step in range(22):
        index = (step + 4) % 22
        letter = ut_scalar_at(code,index)
        n = 35
        while n >= 0 and ut_scalar_at(alphabet,n) != letter:
            n -= 1
        if n < 0:
            return False
        if index < 2 or (index >= 4 and index < 8):
            if n < 10:
                return False
            total = (total * 10 + n // 10) % 97
        else:
            if n >= 10:
                return False
            if index < 4:
                check = 10 * check + n
        total = (total * 10 + n % 10) % 97
    return check >= 2 and check <= 98 and total == 1`,
  go: `func iban(raw string) bool {
    digits := "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    entries := make([]int, 22)
    used := 0
    for i := 0; i < ut_scalar_length(raw); i++ {
        token := ut_scalar_at(raw,i)
        if token != " " {
            if used >= 22 {
                return false
            }
            k := 0
            for k < 36 && ut_scalar_at(digits,k) != token {
                k++
            }
            if k == 36 {
                return false
            }
            entries[used] = k
            used++
        }
    }
    if used != 22 || entries[0] != 16 || entries[1] != 11 || entries[2] >= 10 || entries[3] >= 10 {
        return false
    }
    acc := 0
    for j := 4; j < 8; j++ {
        if entries[j] < 10 {
            return false
        }
        acc = (acc * 100 + entries[j]) % 97
    }
    for p := 8; p < 22; p++ {
        if entries[p] > 9 {
            return false
        }
        acc = (acc * 10 + entries[p]) % 97
    }
    acc = (acc * 100 + entries[0]) % 97
    acc = (acc * 100 + entries[1]) % 97
    return entries[2] * 10 + entries[3] == 98 - (acc * 100) % 97
}`,
  rust: `fn iban(raw: &str) -> bool {
    let chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let mut pos = 22;
    let mut sum = 161100 % 97;
    let mut power = 1000000 % 97;
    let mut check = 0;
    let size = ut_scalar_length(raw);
    for j in 0..size {
        let c = ut_scalar_at(raw,size - 1 - j);
        if c != " " {
            pos -= 1;
            if pos < 0 || (pos == 0 && c != "G") || (pos == 1 && c != "B") {
                return false;
            }
            let mut v = 0;
            while v < 36 && ut_scalar_at(chars,v) != c {
                v += 1;
            }
            if v == 36 {
                return false;
            }
            if pos >= 4 {
                if (pos < 8 && v < 10) || (pos >= 8 && v >= 10) {
                    return false;
                }
                sum = (sum + power * v) % 97;
                power = (power * 10) % 97;
                if v >= 10 {
                    power = (power * 10) % 97;
                }
            } else if pos >= 2 {
                if v > 9 {
                    return false;
                }
                if pos == 2 {
                    check += v * 10;
                } else {
                    check += v;
                }
            }
        }
    }
    return pos == 0 && check == 98 - sum;
}`,
});
