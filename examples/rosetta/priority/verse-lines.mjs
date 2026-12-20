// Keep the full countdown and its singular and zero transitions visible.
function label(n) {
  return [n, n === 1 ? 'bottle' : 'bottles', 'of beer'].join(' ');
}
function countdown(count) {
  return Array.from({ length: count }, (_, i) =>
    [
      `${label(count - i)} on the wall`,
      label(count - i),
      'Take one down, pass it around',
      `${label(count - i - 1)} on the wall`,
    ].join('\n')
  ).join('\n\n');
}
const bottles = {
  pageid: 1018,
  revision: 420288,
  name: 'bottles',
  inputs: [[99], [2], [1], [0]],
  expected: [99, 2, 1, 0].map(countdown),
  javascript: `function bottles(start) {
  let out = "";
  for (let n = start; n > 0; n--) {
    let noun = "bottles";
    if (n === 1) {
      noun = "bottle";
    }
    const label = \`\${n} \${noun} of beer\`;
    if (n < start) {
      out += "\\n\\n";
    }
    out = \`\${out}\${label} on the wall\\n\${label}\\nTake one down, pass it around\\n\`;
    const next = n - 1;
    let rest = "bottles";
    if (next === 1) {
      rest = "bottle";
    }
    out = \`\${out}\${next} \${rest} of beer on the wall\`;
  }
  return out;
}`,
  python: `def bottles(start):
    out = ""
    for i in range(start):
        n = start - i
        next_value = n - 1
        word = "bottles"
        after = "bottles"
        if n == 1:
            word = "bottle"
        if next_value == 1:
            after = "bottle"
        if i > 0:
            out += "\\n\\n"
        line = f"{n} {word} of beer"
        out = f"{out}{line} on the wall\\n{line}\\n"
        out += "Take one down, pass it around\\n"
        out = f"{out}{next_value} {after} of beer on the wall"
    return out`,
  go: `func bottles(start int) string {
    out := ""
    n := start
    for n > 0 {
        if n != start {
            out += "\\n\\n"
        }
        noun := "bottles"
        if n == 1 {
            noun = "bottle"
        }
        line := fmt.Sprintf("%v %v of beer", n, noun)
        out = fmt.Sprintf("%v%v on the wall\\n%v\\n", out, line, line)
        out += "Take one down, pass it around\\n"
        n--
        noun = "bottles"
        if n == 1 {
            noun = "bottle"
        }
        out = fmt.Sprintf("%v%v %v of beer on the wall", out, n, noun)
    }
    return out
}`,
  rust: `fn bottles(start: i64) -> String {
    let mut output = String::new();
    let mut n = start;
    while n > 0 {
        let mut current = format!("{} bottles of beer", n);
        if n == 1 {
            current = format!("{} bottle of beer", n);
        }
        if n < start {
            output.push_str("\\n\\n");
        }
        output.push_str(&current);
        output.push_str(" on the wall\\n");
        output.push_str(&current);
        output.push_str("\\nTake one down, pass it around\\n");
        n -= 1;
        if n == 1 {
            output.push_str("1 bottle of beer on the wall");
        } else {
            output = format!("{}{} bottles of beer on the wall", output, n);
        }
    }
    return output;
}`,
};

// A cumulative verse uses a new gift and all preceding gifts in reverse.
const days =
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(
    ' '
  );
const gifts = [
  'a partridge in a pear tree',
  'two turtle doves',
  'three French hens',
  'four calling birds',
  'five gold rings',
  'six geese a-laying',
  'seven swans a-swimming',
  'eight maids a-milking',
  'nine ladies dancing',
  'ten lords a-leaping',
  'eleven pipers piping',
  'twelve drummers drumming',
];
const carol = {
  pageid: 9835,
  revision: 418498,
  name: 'carol',
  textLists: true,
  inputs: [[days, gifts]],
  expected: [
    days
      .map((day, i) =>
        [
          `On the ${day} day of Christmas`,
          'my true love gave to me',
          ...gifts.slice(1, i + 1).reverse(),
          (i ? 'and ' : '') + gifts[0],
        ].join('\n')
      )
      .join('\n\n'),
  ],
  javascript: `function carol(days, gifts) {
  let out = "";
  for (let i = 0; i < days.length; i++) {
    if (i > 0) {
      out += "\\n\\n";
    }
    out += "On the ";
    out += days[i];
    out += " day of Christmas\\nmy true love gave to me";
    for (let j = i; j >= 0; j--) {
      out += "\\n";
      if (j === 0 && i > 0) {
        out += "and ";
      }
      out += gifts[j];
    }
  }
  return out;
}`,
  python: `def carol(days, gifts):
    line = ""
    for i in range(len(days)):
        if i > 0:
            line += "\\n\\n"
        line = f"{line}On the {days[i]} day of Christmas\\nmy true love gave to me\\n"
        for k in range(i):
            line += gifts[i - k]
            line += "\\n"
        if i != 0:
            line += "and "
        line += gifts[0]
    return line`,
  go: `func carol(days []string, gifts []string) string {
    out := ""
    for i := 0; i < len(days); i++ {
        if i != 0 {
            out += "\\n\\n"
        }
        out = fmt.Sprintf("%vOn the %v day of Christmas\\nmy true love gave to me\\n", out, days[i])
        j := i
        for j > 0 {
            out += gifts[j]
            out += "\\n"
            j--
        }
        if i > 0 {
            out += "and "
        }
        out += gifts[0]
    }
    return out
}`,
  rust: `fn carol(days: Vec<String>, gifts: Vec<String>) -> String {
    let n = days.len() as i64;
    let mut result = String::new();
    for i in 0..n {
        if i > 0 {
            result.push_str("\\n\\n");
        }
        result.push_str("On the ");
        result.push_str(&days[i as usize]);
        result.push_str(" day of Christmas\\nmy true love gave to me");
        let mut j = i;
        while j >= 0 {
            result.push_str("\\n");
            if i > 0 && j == 0 {
                result.push_str("and ");
            }
            result.push_str(&gifts[j as usize]);
            j -= 1;
        }
    }
    return result;
}`,
};
export const verseLines = [bottles, carol];
