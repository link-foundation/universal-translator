import { withText } from './strings.mjs';

// The first seven checks are the pinned cases. The last two accepted
// codes also exercise all-numeric and all-alphabetic security identifiers.
const cases = [
  ['US0378331005', 1],
  ['US0373831005', 0],
  ['U50378331005', 0],
  ['US03378331005', 0],
  ['AU0000XVGZA3', 1],
  ['AU0000VXGZA3', 1],
  ['FR0000988040', 1],
  ['US037833100', 0],
  ['us0378331005', 0],
  ['US03783!1005', 0],
  ['FR000098804O', 0],
  ['US03783🐝1005', 0],
  ['', 0],
  ['AA0000000063', 1],
  ['ZZZZZZZZZZZ6', 1],
];

export const isin = withText({
  pageid: 10529,
  revision: 420548,
  name: 'isin',
  predicates: true,
  inputs: cases.map(([code]) => [code]),
  expected: cases.map(([, ok]) => ok),
  javascript: `function isin(code) {
  if (ut_scalar_length(code) !== 12) return false;
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let weight = 1;
  let sum = 0;
  let pos = 11;
  while (pos >= 0) {
    const symbol = ut_scalar_at(code, pos);
    let value = 0;
    while (value < 36 && ut_scalar_at(alphabet, value) !== symbol) value++;
    if (value === 36 || (pos < 2 && value < 10) || (pos === 11 && value >= 10)) return false;
    let more = 1;
    while (more === 1) {
      const term = value % 10 * weight;
      sum += term % 10 + Math.trunc(term / 10);
      weight = 3 - weight;
      value = Math.trunc(value / 10);
      if (value === 0) more = 0;
    }
    pos--;
  }
  return sum % 10 === 0;
}`,
  python: `def isin(code):
    if ut_scalar_length(code) != 12:
        return False
    alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    digits = [0]
    for i in range(12):
        symbol = ut_scalar_at(code, i)
        v = 35
        while v >= 0 and ut_scalar_at(alphabet, v) != symbol:
            v -= 1
        if v < 0 or (i <= 1 and v <= 9) or (i == 11 and v > 9):
            return False
        if v > 9:
            digits.append(v // 10)
        digits.append(v % 10)
    total = 0
    j = len(digits) - 1
    while j > 0:
        total += digits[j]
        twice = digits[j - 1] * 2
        if twice >= 10:
            twice -= 9
        total += twice
        j -= 2
    return total % 10 == 0`,
  go: `func isin(code string) bool {
    if ut_scalar_length(code) != 12 {
        return false
    }
    chars := "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    single := 0
    doubled := 0
    for i := 0; i < 12; i++ {
        symbol := ut_scalar_at(code,i)
        n := 0
        for n < 36 && ut_scalar_at(chars,n) != symbol {
            n++
        }
        if n == 36 || (i < 2 && n < 10) || (i == 11 && n > 9) {
            return false
        }
        if n > 9 {
            high := n / 10
            old := single
            single = doubled + high
            doubled = old + 2 * high
        }
        digit := n % 10
        oldSum := single
        single = doubled + digit
        doubled = oldSum + 2 * digit
        if digit > 4 {
            doubled -= 9
        }
    }
    return single % 10 == 0
}`,
  rust: `fn isin(code: &str) -> bool {
    if ut_scalar_length(code) != 12 {
        return false;
    }
    let table = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let mut total = 0;
    let mut place = 0;
    for offset in 0..12 {
        let c = ut_scalar_at(code, 11 - offset);
        let mut rank = 0;
        while rank < 36 && ut_scalar_at(table, rank) != c {
            rank += 1;
        }
        if rank > 35 || (offset >= 10 && rank < 10) || (offset == 0 && rank >= 10) {
            return false;
        }
        let mut units = rank % 10;
        if place % 2 == 1 {
            units *= 2;
            if units > 9 {
                units -= 9;
            }
        }
        total += units;
        place += 1;
        if rank >= 10 {
            total += (1 + place % 2) * (rank / 10);
            place += 1;
        }
    }
    return total % 10 == 0;
}`,
});
