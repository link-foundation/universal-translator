import { withText } from './strings.mjs';

// Fixed-width abbreviations from the 32-point compass rose. Keep the
// input spelling in the third column and compute with hundredths of a degree.
const directions = [
  'N',
  'NbE',
  'NNE',
  'NEbN',
  'NE',
  'NEbE',
  'ENE',
  'EbN',
  'E',
  'EbS',
  'ESE',
  'SEbE',
  'SE',
  'SEbS',
  'SSE',
  'SbE',
  'S',
  'SbW',
  'SSW',
  'SWbS',
  'SW',
  'SWbW',
  'WSW',
  'WbS',
  'W',
  'WbN',
  'WNW',
  'NWbW',
  'NW',
  'NWbN',
  'NNW',
  'NbW',
];
const labels = directions.map((name) => name.padEnd(4)).join('');
const degrees = [
  '0.0',
  '16.87',
  '16.88',
  '33.75',
  '50.62',
  '50.63',
  '67.5',
  '84.37',
  '84.38',
  '101.25',
  '118.12',
  '118.13',
  '135.0',
  '151.87',
  '151.88',
  '168.75',
  '185.62',
  '185.63',
  '202.5',
  '219.37',
  '219.38',
  '236.25',
  '253.12',
  '253.13',
  '270.0',
  '286.87',
  '286.88',
  '303.75',
  '320.62',
  '320.63',
  '337.5',
  '354.37',
  '354.38',
];
export const compass = withText({
  pageid: 6821,
  revision: 418263,
  name: 'compass',
  inputs: degrees.map((d) => [d]),
  expected: degrees.map((d, i) => `${(i % 32) + 1} ${directions[i % 32]} ${d}`),
  javascript: `function compass(degrees) {
  const size = ut_scalar_length(degrees);
  let angle = 0;
  let dot = size;
  for (let i = 0; i < size; i++) {
    const c = ut_scalar_at(degrees,i);
    if (c === ".") {
      dot = i;
    } else {
      let d = 0;
      while (ut_scalar_at("0123456789",d) !== c) d++;
      angle = angle * 10 + d;
    }
  }
  if (dot + 2 === size) angle *= 10;
  const sector = Math.trunc((angle * 2 + 1125) / 2250) % 32;
  const index = sector + 1;
  let point = "";
  for (let j = 0; j < 4; j++) {
    const letter = ut_scalar_at("${labels}",sector * 4 + j);
    if (letter !== " ") point += letter;
  }
  return \`\${index} \${point} \${degrees}\`;
}`,
  python: `def compass(text):
    value = 0
    places = 0
    fraction = 0
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text,i)
        if c == ".":
            fraction = 1
        else:
            for d in range(10):
                if c == ut_scalar_at("0123456789",d):
                    value = 10 * value + d
            places += fraction
    while places < 2:
        value *= 10
        places += 1
    pos = 0
    while value >= 563:
        pos += 1
        value -= 1125
    index = pos % 32 + 1
    start = (index - 1) * 4
    names = "${labels}"
    end = start + 4
    while ut_scalar_at(names,end-1) == " ":
        end -= 1
    name = ut_scalar_slice(names,start,end)
    return f"{index} {name} {text}"`,
  go: `func compass(s string) string {
    angle := 0
    n := ut_scalar_length(s)
    factor := 1
    if ut_scalar_at(s,n-2) == "." {
        factor = 10
    }
    for i := n - 1; i >= 0; i-- {
        ch := ut_scalar_at(s,i)
        if ch == "." {
            factor = 100
        } else {
            digit := 0
            for ut_scalar_at("0123456789",digit) != ch {
                digit++
            }
            angle += digit * factor
            factor *= 10
        }
    }
    id := (angle + 562) / 1125 % 32
    point := ""
    for k := id * 4; k < id * 4 + 4; k++ {
        symbol := ut_scalar_at("${labels}",k)
        if symbol != " " {
            point += symbol
        }
    }
    number := id + 1
    return fmt.Sprintf("%v %v %v",number,point,s)
}`,
  rust: `fn compass(input: &str) -> String {
    let n = ut_scalar_length(input);
    let mut total = 0;
    let mut scale = 100;
    let mut decimal = 0;
    for i in 0..n {
        let c = ut_scalar_at(input,i);
        if c == "." {
            decimal = 1;
        } else {
            let mut k = 0;
            while ut_scalar_at("0123456789",k) != c {
                k += 1;
            }
            total = total * 10 + k;
            if decimal == 1 {
                scale /= 10;
            }
        }
    }
    let half_steps = total * scale * 2 / 1125;
    let slot = (half_steps + 1) / 2 % 32;
    let labels = "${labels}";
    let first = slot * 4;
    let mut last = first;
    while last < first + 4 && ut_scalar_at(labels,last) != " " {
        last += 1;
    }
    let direction = ut_scalar_slice(labels,first,last);
    let index = slot + 1;
    return format!("{} {} {}",index,direction,input);
}`,
});
