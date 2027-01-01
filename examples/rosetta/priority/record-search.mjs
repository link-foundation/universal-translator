import { withText } from './strings.mjs';

// Keep the records in the task's order. Use parallel columns in the
// programs because not every target has record or closure types. A row
// number ties the two fields together. Population is in 0.01 million
// units so the threshold and printed decimal are exact on every target.
export const cities = [
  { name: 'Lagos', population: 2100 },
  { name: 'Cairo', population: 1520 },
  { name: 'Kinshasa-Brazzaville', population: 1130 },
  { name: 'Greater Johannesburg', population: 755 },
  { name: 'Mogadishu', population: 585 },
  { name: 'Khartoum-Omdurman', population: 498 },
  { name: 'Dar Es Salaam', population: 470 },
  { name: 'Alexandria', population: 458 },
  { name: 'Abidjan', population: 440 },
  { name: 'Casablanca', population: 398 },
];

// Dispatch the predicate by number. An exact name projects the index,
// a strict upper bound projects the name, and an initial projects the
// population. Reuse the same searches over unsorted and duplicate rows.
function search(records, kind, key, limit) {
  return [
    records.map((r) => r.name),
    records.map((r) => r.population),
    kind,
    key,
    limit,
  ];
}
const other = [
  { name: 'Évora', population: 500 },
  { name: 'A', population: 601 },
  { name: 'Évora', population: 410 },
  { name: 'Azul', population: 111 },
];

export const recordSearch = withText({
  pageid: 10826,
  revision: 418260,
  name: 'firstrecord',
  textLists: [0],
  inputs: [
    search(cities, 0, 'Dar Es Salaam', 0),
    search(cities, 1, '', 500),
    search(cities, 2, 'A', 0),
    search(other, 0, 'Évora', 0),
    search(other, 1, '', 500),
    search(other, 2, 'A', 0),
    search(other, 2, 'Z', 0),
  ],
  expected: ['6', 'Khartoum-Omdurman', '4.58', '0', 'Évora', '6.01', 'missing'],
  javascript: `function firstrecord(names, counts, kind, key, limit) {
  for (let i = 0; i < names.length; i++) {
    if (kind === 0 && names[i] === key) {
      return \`\${i}\`;
    }
    if (kind === 1 && counts[i] < limit) {
      return names[i];
    }
    if (kind === 2 && ut_scalar_length(names[i]) > 0 && ut_scalar_at(names[i], 0) === key) {
      const units = Math.floor(counts[i] / 100);
      const tenths = Math.floor(counts[i] / 10) % 10;
      const last = counts[i] % 10;
      return \`\${units}.\${tenths}\${last}\`;
    }
  }
  return "missing";
}`,
  python: `def firstrecord(labels, sizes, mode, text, bound):
    index = 0
    while index < len(labels):
        label = labels[index]
        size = sizes[index]
        if mode == 0:
            if label == text:
                return f"{index}"
        elif mode == 1:
            if size < bound:
                return label
        elif ut_scalar_length(label) > 0 and ut_scalar_at(label, 0) == text:
            a = size // 100
            b = size // 10 % 10
            c = size % 10
            return f"{a}.{b}{c}"
        index += 1
    return "missing"`,
  go: `func firstrecord(names []string, sizes []int, kind int, key string, limit int) string {
    result := "missing"
    for j := len(names) - 1; j >= 0; j-- {
        if kind == 1 && sizes[j] < limit {
            result = names[j]
        } else if kind == 0 && key == names[j] {
            result = fmt.Sprintf("%v", j)
        } else if kind == 2 && ut_scalar_length(names[j]) > 0 && key == ut_scalar_at(names[j], 0) {
            value := sizes[j]
            result = fmt.Sprintf("%v.%v%v", value / 100, value / 10 % 10, value % 10)
        }
    }
    return result
}`,
  rust: `fn firstrecord(names: Vec<String>, sizes: Vec<i64>, mode: i64, key: &str, limit: i64) -> String {
    let n = names.len() as i64;
    for i in 0..n {
        let value = sizes[i as usize];
        if mode == 1 && value < limit {
            return names[i as usize].clone();
        }
        if mode == 0 && names[i as usize] == key {
            return format!("{}", i);
        }
        if mode == 2 && ut_scalar_length(&names[i as usize]) > 0 && ut_scalar_at(&names[i as usize], 0) == key {
            let whole = value / 100;
            let part = value % 100;
            return format!("{}.{}{}", whole, part / 10, part % 10);
        }
    }
    return String::from("missing");
}`,
});
