import { withText } from './strings.mjs';

// A bar marks the expected boundary. Spaces around it remain in the
// input, but leading spaces are removed from the number in the output.
const addresses = [
  'Plataanstraat| 5',
  'Straat| 12',
  'Straat| 12 II',
  'Dr. J. Straat|   12',
  'Dr. J. Straat| 12 a',
  'Dr. J. Straat| 12-14',
  'Laan 1940 – 1945| 37',
  'Plein 1940| 2',
  '1213-laan| 11',
  '16 april 1944 Pad| 1',
  '1e Kruisweg| 36',
  'Laan 1940-’45| 66',
  'Laan ’40-’45|',
  'Langeloërduinen 3| 46',
  'Marienwaerdt 2e Dreef| 2',
  'Provincialeweg N205| 1',
  'Rivium 2e Straat| 59.',
  'Nieuwe gracht| 20rd',
  'Nieuwe gracht| 20rd 2',
  'Nieuwe gracht| 20zw /2',
  'Nieuwe gracht| 20zw/3',
  'Nieuwe gracht| 20 zw/4',
  'Bahnhofstr.| 4',
  'Wertstr.| 10',
  'Lindenhof| 1',
  'Nordesch| 20',
  'Weilstr.| 6',
  'Harthauer Weg| 2',
  'Mainaustr.| 49',
  'August-Horch-Str.| 3',
  'Marktplatz| 31',
  'Schmidener Weg| 3',
  'Karl-Weysser-Str.| 6',
  'Test 5| 8',
  'Élan| 7zw 3',
  '🛤 1e straat| 7rd 11',
  'No number|',
  '|',
];

// Take the last word starting with an ASCII digit. A following unit
// number belongs to the same house when the previous word ends in rd/zw.
export const addressesTask = withText({
  pageid: 10203,
  revision: 420891,
  name: 'separate',
  inputs: addresses.map((line) => [line.replaceAll('|', '')]),
  expected: addresses.map((line) => line.replace(/\| */gu, '|')),
  javascript: `function separate(line) {
  const size = ut_scalar_length(line);
  let split = size;
  let unit = 0;
  let i = 1;
  while (i < size) {
    const symbol = ut_scalar_at(line, i);
    if (ut_scalar_at(line, i - 1) === " " && symbol !== " ") {
      if (ut_scalar_compare(symbol, "0") >= 0 && ut_scalar_compare(symbol, "9") <= 0) {
        if (unit === 0) split = i;
        let end = i + 1;
        while (end < size && ut_scalar_at(line, end) !== " ") end++;
        unit = 0;
        if (end - i >= 3) {
          const suffix = ut_scalar_slice(line, end - 2, end);
          if (suffix === "rd" || suffix === "zw") unit = 1;
        }
      } else {
        unit = 0;
      }
    }
    i++;
  }
  let cut = split;
  while (cut > 0 && ut_scalar_at(line, cut - 1) === " ") cut--;
  const street = ut_scalar_slice(line, 0, cut);
  const number = ut_scalar_slice(line, split, size);
  return \`\${street}|\${number}\`;
}`,
  python: `def separate(text):
    end = ut_scalar_length(text)
    start = end
    right = end
    while right > 0:
        left = right
        while left > 0 and ut_scalar_at(text, left - 1) != " ":
            left -= 1
        if left > 0 and left < right:
            first = ut_scalar_at(text, left)
            if ut_scalar_compare(first, "0") >= 0 and ut_scalar_compare(first, "9") <= 0:
                if start == end:
                    start = left
                else:
                    suffix = ut_scalar_slice(text, right - 2, right)
                    if right - left >= 3 and (suffix == "rd" or suffix == "zw"):
                        start = left
                    right = 0
            else:
                if start < end:
                    right = 0
        if right > 0:
            right = left - 1
    stop = start
    while stop > 0 and ut_scalar_at(text, stop - 1) == " ":
        stop -= 1
    road = ut_scalar_slice(text, 0, stop)
    house = ut_scalar_slice(text, start, end)
    return f"{road}|{house}"`,
  go: `func separate(line string) string {
    length := ut_scalar_length(line)
    pos := length
    limit := length
    inUnit := 0
    i := 0
    for i < length {
        j := i
        for j < length && ut_scalar_at(line, j) != " " {
            j++
        }
        if i > 0 && j > i {
            head := ut_scalar_at(line, i)
            if ut_scalar_compare(head, "0") >= 0 && ut_scalar_compare(head, "9") <= 0 {
                if inUnit == 0 {
                    pos = i
                    limit = i
                    for limit > 0 && ut_scalar_at(line, limit - 1) == " " {
                        limit--
                    }
                }
                inUnit = 0
                if j - i > 2 {
                    tag := ut_scalar_slice(line, j - 2, j)
                    if tag == "rd" || tag == "zw" {
                        inUnit = 1
                    }
                }
            } else {
                inUnit = 0
            }
        }
        i = j + 1
    }
    name := ut_scalar_slice(line, 0, limit)
    address := ut_scalar_slice(line, pos, length)
    return fmt.Sprintf("%v|%v", name, address)
}`,
  rust: `fn separate(line: &str) -> String {
    let n = ut_scalar_length(line);
    let mut last = n;
    let mut left = n;
    for i in 1..n {
        if ut_scalar_at(line, i - 1) == " " && ut_scalar_at(line, i) != " " {
            let c = ut_scalar_at(line, i);
            let previous = left;
            left = n;
            if ut_scalar_compare(&c, "0") >= 0 && ut_scalar_compare(&c, "9") <= 0 {
                left = i;
                last = i;
                if previous < i {
                    let mut edge = i;
                    while edge > previous && ut_scalar_at(line, edge - 1) == " " {
                        edge -= 1;
                    }
                    if edge - previous >= 3 {
                        let tag = ut_scalar_slice(line, edge - 2, edge);
                        if tag == "rd" || tag == "zw" {
                            last = previous;
                        }
                    }
                }
            }
        }
    }
    let mut end = last;
    while end > 0 && ut_scalar_at(line, end - 1) == " " {
        end -= 1;
    }
    let street = ut_scalar_slice(line, 0, end);
    let house = ut_scalar_slice(line, last, n);
    return format!("{}|{}", street, house);
}`,
});
