import { withText } from './strings.mjs';

const numerals = [
  [26, 16, '1a'],
  [0, 2, '000'],
  [255, 2, '1011'],
  [64, 8, '007'],
  [123456, 10, '4711'],
  [35, 36, 'zz'],
  [46656, 36, 'a9z'],
  [42, 3, '102'],
];
const conversion = withText({
  pageid: 1035,
  revision: 413802,
  name: 'conversions',
  inputs: numerals,
  expected: numerals.map(
    ([number, base, text]) =>
      `${number.toString(base)} ${Number.parseInt(text, base)}`
  ),
  javascript: `function encode_base(value, base) {
  const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
  let rest = value;
  let output = ut_scalar_at(digits, rest % base);
  while (rest >= base) {
    rest = Math.floor(rest / base);
    output = ut_scalar_at(digits, rest % base) + output;
  }
  return output;
}

function decode_base(text, base) {
  const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
  let value = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    let k = 0;
    while (ut_scalar_compare(ut_scalar_at(digits, k), ut_scalar_at(text, i)) !== 0) {
      k++;
    }
    value = value * base + k;
  }
  return value;
}

function conversions(number, base, text) {
  const encoded = encode_base(number, base);
  const decoded = decode_base(text, base);
  return \`\${encoded} \${decoded}\`;
}`,
  python: `def encode_base(number, base):
    symbols = "0123456789abcdefghijklmnopqrstuvwxyz"
    power = 1
    while power <= number // base:
        power *= base
    result = ""
    while power > 0:
        result += ut_scalar_at(symbols, (number // power) % base)
        power = power // base
    return result

def decode_base(text, base):
    symbols = "0123456789abcdefghijklmnopqrstuvwxyz"
    weight = 1
    result = 0
    pos = ut_scalar_length(text)
    while pos > 0:
        pos -= 1
        for digit in range(base):
            if ut_scalar_compare(ut_scalar_at(text, pos), ut_scalar_at(symbols, digit)) == 0:
                result += digit * weight
        weight *= base
    return result

def conversions(number, base, text):
    encoded = encode_base(number, base)
    decoded = decode_base(text, base)
    return f"{encoded} {decoded}"`,
  go: `func encode_base(number int, base int) string {
    alphabet := "0123456789abcdefghijklmnopqrstuvwxyz"
    if number == 0 {
        return "0"
    }
    output := ""
    for number > 0 {
        output = ut_scalar_at(alphabet, number % base) + output
        number = number / base
    }
    return output
}

func decode_base(text string, base int) int {
    alphabet := "0123456789abcdefghijklmnopqrstuvwxyz"
    total := 0
    for i := 0; i < ut_scalar_length(text); i++ {
        total *= base
        for k := 0; k < base; k++ {
            if ut_scalar_compare(ut_scalar_at(text, i), ut_scalar_at(alphabet, k)) == 0 {
                total += k
            }
        }
    }
    return total
}

func conversions(number int, base int, text string) string {
    encoded := encode_base(number, base)
    decoded := decode_base(text, base)
    return fmt.Sprintf("%v %v", encoded, decoded)
}`,
  rust: `fn encode_base(number: i64, base: i64) -> String {
    let digits = "0123456789abcdefghijklmnopqrstuvwxyz";
    let mut result = String::new();
    if number >= base {
        result = encode_base(number / base, base);
    }
    result.push_str(&ut_scalar_at(digits, number % base));
    return result;
}

fn decode_base(text: &str, base: i64) -> i64 {
    let digits = "0123456789abcdefghijklmnopqrstuvwxyz";
    let mut value = 0;
    for i in 0..ut_scalar_length(text) {
        let c = ut_scalar_at(text, i);
        let mut digit = base - 1;
        while ut_scalar_compare(&c, &ut_scalar_at(digits, digit)) != 0 {
            digit -= 1;
        }
        value = base * value + digit;
    }
    return value;
}

fn conversions(number: i64, base: i64, text: &str) -> String {
    let encoded = encode_base(number, base);
    let decoded = decode_base(text, base);
    return format!("{} {}", encoded, decoded);
}`,
});

const limits = [5, 2, 4, 6, 8];
const powers = {
  pageid: 13804,
  revision: 420658,
  name: 'distinct_powers',
  inputs: limits.map((n) => [n]),
  expected: limits.map((n) => {
    const range = Array.from({ length: n - 1 }, (_, i) => i + 2);
    return [...new Set(range.flatMap((a) => range.map((b) => a ** b)))]
      .sort((a, b) => a - b)
      .join(' ');
  }),
  javascript: `function distinct_powers(limit) {
  const capacity = (limit - 1) * (limit - 1);
  const values = new Array(capacity).fill(0);
  let count = 0;
  for (let a = 2; a <= limit; a++) {
    let value = a;
    for (let b = 2; b <= limit; b++) {
      value *= a;
      let pos = 0;
      while (pos < count && values[pos] < value) {
        pos++;
      }
      if (pos === count || values[pos] !== value) {
        for (let j = count; j > pos; j--) {
          values[j] = values[j - 1];
        }
        values[pos] = value;
        count++;
      }
    }
  }
  let result = "";
  for (let k = 0; k < count; k++) {
    if (k > 0) {
      result += " ";
    }
    result = \`\${result}\${values[k]}\`;
  }
  return result;
}`,
  python: `def distinct_powers(limit):
    size = (limit - 1) * (limit - 1)
    terms = [0] * size
    end = 0
    for base in range(2, limit + 1):
        term = base
        for exponent in range(2, limit + 1):
            term *= base
            i = end
            while i > 0 and terms[i - 1] > term:
                terms[i] = terms[i - 1]
                i -= 1
            terms[i] = term
            end += 1
    out = ""
    previous = 0
    for j in range(end):
        value = terms[j]
        if value != previous:
            if j > 0:
                out += " "
            out = f"{out}{value}"
            previous = value
    return out`,
  go: `func distinct_powers(limit int) string {
    width := limit - 1
    terms := make([]int, width * width)
    size := 0
    for base := 2; base <= limit; base++ {
        power := base
        for exponent := 2; exponent <= limit; exponent++ {
            power *= base
            terms[size] = power
            size++
        }
    }
    result := ""
    previous := 0
    for i := 0; i < size; i++ {
        best := i
        for j := i + 1; j < size; j++ {
            if terms[j] < terms[best] {
                best = j
            }
        }
        value := terms[best]
        terms[best] = terms[i]
        terms[i] = value
        if value != previous {
            if i > 0 {
                result += " "
            }
            result = fmt.Sprintf("%v%v", result, value)
            previous = value
        }
    }
    return result
}`,
  rust: `fn distinct_powers(limit: i64) -> String {
    let size = (limit - 1) * (limit - 1);
    let mut values = vec![0; size as usize];
    let mut count = 0;
    for a in 2..limit + 1 {
        let mut v = a;
        for _b in 2..limit + 1 {
            v *= a;
            let mut low = 0;
            let mut high = count;
            while low < high {
                let mid = (low + high) / 2;
                if values[mid as usize] < v {
                    low = mid + 1;
                } else {
                    high = mid;
                }
            }
            if low == count || values[low as usize] != v {
                let mut k = count;
                while k > low {
                    values[k as usize] = values[(k - 1) as usize];
                    k -= 1;
                }
                values[low as usize] = v;
                count += 1;
            }
        }
    }
    let mut output = String::new();
    for p in 0..count {
        if p > 0 {
            output.push_str(" ");
        }
        output = format!("{}{}", output, values[p as usize]);
    }
    return output;
}`,
};
export const digitSets = [conversion, powers];
