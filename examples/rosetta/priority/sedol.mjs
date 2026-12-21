import { withText } from './strings.mjs';

// The supplied six-character codes have weights 1,3,1,7,3,9.
// Vowels have positions in base 36 but cannot occur in a SEDOL.
const invalid = [
  '12345',
  '1234567',
  '',
  'A12345',
  '01234E',
  'I12345',
  'O12345',
  'U12345',
  'b0YBKJ',
  'AB!123',
  'B0!BKJ',
  'B💧YBKJ',
];
export const sedol = withText({
  pageid: 1304,
  revision: 420388,
  name: 'sedol',
  inputs: [
    '710889',
    'B0YBKJ',
    '406566',
    'B0YBLH',
    '228276',
    'B0YBKL',
    '557910',
    'B0YBKR',
    '585284',
    'B0YBKT',
    'B00030',
    ...invalid,
  ].map((code) => [code]),
  expected: [
    '7108899',
    'B0YBKJ7',
    '4065663',
    'B0YBLH2',
    '2282765',
    'B0YBKL9',
    '5579107',
    'B0YBKR5',
    '5852842',
    'B0YBKT7',
    'B000300',
    ...invalid.map(() => 'invalid'),
  ],
  javascript: `function sedol(code) {
  if (ut_scalar_length(code) !== 6) return "invalid";
  const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const weights = [1, 3, 1, 7, 3, 9];
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    const letter = ut_scalar_at(code, i);
    let v = 0;
    while (v < 36 && ut_scalar_at(digits, v) !== letter) v++;
    if (v === 36 || v === 10 || v === 14 || v === 18 || v === 24 || v === 30) return "invalid";
    sum += weights[i] * v;
  }
  const check = (10 - sum % 10) % 10;
  return \`\${code}\${check}\`;
}`,
  python: `def sedol(code):
    if ut_scalar_length(code) != 6:
        return "invalid"
    alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    weights = [1, 3, 1, 7, 3, 9]
    total = 0
    j = 5
    while j >= 0:
        item = ut_scalar_at(code, j)
        if item == "A" or item == "E" or item == "I" or item == "O" or item == "U":
            return "invalid"
        position = 35
        while position >= 0 and item != ut_scalar_at(alphabet, position):
            position -= 1
        if position < 0:
            return "invalid"
        total += position * weights[j]
        j -= 1
    check = 0
    while (total + check) % 10 != 0:
        check += 1
    return f"{code}{check}"`,
  go: `func sedol(code string) string {
  if ut_scalar_length(code) != 6 {
    return "invalid"
  }
  alphabet := "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  weights := []int{1, 3, 1, 7, 3, 9}
  checksum := 0
  for i := 0; i < 6; i++ {
    c := ut_scalar_at(code, i)
    n := 0
    for n < 36 && c != ut_scalar_at(alphabet, n) {
      n++
    }
    if n == 36 || c == "A" || c == "E" || c == "I" || c == "O" || c == "U" {
      return "invalid"
    }
    checksum = (checksum + n * weights[i]) % 10
  }
  digit := (10 - checksum) % 10
  return fmt.Sprintf("%v%v", code, digit)
}`,
  rust: `fn sedol(code: &str) -> String {
  if ut_scalar_length(code) != 6 {
    return "invalid".to_string();
  }
  let table = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let weights = vec![1, 3, 1, 7, 3, 9];
  let mut total = 0;
  for i in 0..6 {
    let c = ut_scalar_at(code, i);
    let mut rank = 0;
    while rank < 36 && ut_scalar_at(table, rank) != c {
      rank += 1;
    }
    if rank == 10 || rank == 14 || rank == 18 || rank == 24 || rank == 30 || rank == 36 {
      return "invalid".to_string();
    }
    total += rank * weights[i as usize];
  }
  let digit = (10 - total % 10) % 10;
  return format!("{}{}", code, digit);
}`,
});
