import { withText } from './strings.mjs';

const interpolate = {
  pageid: 3171,
  revision: 416065,
  name: 'rhyme',
  inputs: [['little'], ['big'], ['🌿'], ['white and fluffy']],
  expected: [
    'Mary had a little lamb',
    'Mary had a big lamb',
    'Mary had a 🌿 lamb',
    'Mary had a white and fluffy lamb',
  ],
  javascript: 'function rhyme(word) {\n  return `Mary had a ${word} lamb`;\n}',
  python: `def rhyme(word):
    return f"Mary had a {word} lamb"`,
  go: `func rhyme(word string) string {
    return fmt.Sprintf("Mary had a %v lamb", word)
}`,
  rust: `fn rhyme(word: &str) -> String {
    return format!("Mary had a {} lamb", word);
}`,
};

// Delimit each printed field separately, including empty fields.
// Different escaping and separator characters exercise the full signature.
const escaped = withText({
  pageid: 10223,
  revision: 420563,
  name: 'splitfields',
  inputs: [
    ['one^|uno||three^^^^|four^^^|^cuatro|', '|', '^'],
    ['|a||', '|', '^'],
    ['', ',', '!'],
    ['a!!,b!,c!d', ',', '!'],
    ['x😀y🌿😀z😀', '😀', '🌿'],
    ['a^^|b^|^c', '|', '^'],
  ],
  expected: [
    '[one|uno] [] [three^^] [four^|cuatro] []',
    '[] [a] [] []',
    '[]',
    '[a!] [b,cd]',
    '[x] [y😀z] []',
    '[a^] [b|c]',
  ],
  javascript: `function splitfields(text, separator, escape) {
  let output = "[";
  let quoted = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const c = ut_scalar_at(text, i);
    if (quoted === 1) {
      output += c;
      quoted = 0;
    } else if (ut_scalar_compare(c, escape) === 0) {
      quoted = 1;
    } else if (ut_scalar_compare(c, separator) === 0) {
      output += "] [";
    } else {
      output += c;
    }
  }
  output += "]";
  return output;
}`,
  python: `def splitfields(text, separator, escape):
    size = ut_scalar_length(text)
    result = "["
    pos = 0
    while pos < size:
        c = ut_scalar_at(text, pos)
        pos += 1
        if c == escape:
            if pos < size:
                result += ut_scalar_at(text, pos)
                pos += 1
        elif c == separator:
            result += "] ["
        else:
            result += c
    result += "]"
    return result`,
  go: `func splitfields(text string, separator string, escape string) string {
    result := "["
    quoted := 0
    for i := 0; i < ut_scalar_length(text); i++ {
        letter := ut_scalar_at(text, i)
        if quoted == 0 && letter == separator {
            result += "] ["
        } else if quoted == 0 && letter == escape {
            quoted = 1
        } else {
            result += letter
            quoted = 0
        }
    }
    result += "]"
    return result
}`,
  rust: `fn splitfields(text: &str, separator: &str, escape: &str) -> String {
    let n = ut_scalar_length(text);
    let mut result = String::new();
    result.push_str("[");
    let mut pos = 0;
    while pos < n {
        let c = ut_scalar_at(text, pos);
        if ut_scalar_compare(&c, separator) == 0 {
            result.push_str("] [");
        } else if ut_scalar_compare(&c, escape) == 0 {
            pos += 1;
            if pos < n {
                result.push_str(&ut_scalar_at(text, pos));
            }
        } else {
            result.push_str(&c);
        }
        pos += 1;
    }
    result.push_str("]");
    return result;
}`,
});

// For Python the equivalent standard-library call on this paragraph is
// textwrap.fill(paragraph, width, break_long_words=False, break_on_hyphens=False).
// The source programs implement the greedy algorithm for cross-language use.
const paragraph =
  'We passed a small pond before the path turned toward the hills.';
const wrap = withText({
  pageid: 8617,
  revision: 420154,
  name: 'wrap',
  inputs: [
    [paragraph, 16],
    [paragraph, 24],
    [paragraph, 80],
    ['abc de fg', 6],
    ['', 5],
    ['wide 😀a 🌿', 3],
  ],
  expected: [
    'We passed a\nsmall pond\nbefore the path\nturned toward\nthe hills.',
    'We passed a small pond\nbefore the path turned\ntoward the hills.',
    paragraph,
    'abc de\nfg',
    '',
    'wide\n😀a\n🌿',
  ],
  javascript: `function wrap(text, width) {
  const size = ut_scalar_length(text);
  let result = "";
  let used = 0;
  let start = 0;
  for (let i = 0; i <= size; i++) {
    if (i === size || ut_scalar_compare(ut_scalar_at(text, i), " ") === 0) {
      const length = i - start;
      if (length > 0) {
        if (used > 0) {
          if (used + length + 1 > width) {
            result += "\\n";
            used = 0;
          } else {
            result += " ";
            used++;
          }
        }
        result += ut_scalar_slice(text, start, i);
        used += length;
      }
      start = i + 1;
    }
  }
  return result;
}`,
  python: `def wrap(text, width):
    n = ut_scalar_length(text)
    result = ""
    pos = 0
    used = 0
    while pos < n:
        stop = pos
        while stop < n and ut_scalar_at(text, stop) != " ":
            stop += 1
        length = stop - pos
        if length > 0:
            if used > 0 and used + 1 + length > width:
                result += "\\n"
                used = 0
            elif used > 0:
                result += " "
                used += 1
            result += ut_scalar_slice(text, pos, stop)
            used += length
        pos = stop + 1
    return result`,
  go: `func wrap(text string, width int) string {
    n := ut_scalar_length(text)
    start := 0
    remaining := width
    answer := ""
    for i := 0; i <= n; i++ {
        if i == n || ut_scalar_at(text, i) == " " {
            size := i - start
            if size > 0 {
                if remaining < width && remaining <= size {
                    answer += "\\n"
                    remaining = width
                } else if remaining < width {
                    answer += " "
                    remaining--
                }
                answer += ut_scalar_slice(text, start, i)
                remaining -= size
            }
            start = i + 1
        }
    }
    return answer
}`,
  rust: `fn wrap(text: &str, width: i64) -> String {
    let n = ut_scalar_length(text);
    let mut result = String::new();
    let mut col = 0;
    let mut begin = 0;
    while begin < n {
        let mut end = begin;
        while end < n && ut_scalar_at(text, end) != " " {
            end += 1;
        }
        if end > begin {
            if col > 0 {
                if col + end - begin >= width {
                    result.push_str("\\n");
                    col = 0;
                } else {
                    result.push_str(" ");
                    col += 1;
                }
            }
            result.push_str(&ut_scalar_slice(text, begin, end));
            col += end - begin;
        }
        begin = end + 1;
    }
    return result;
}`,
});

// Treat underscores, hyphens and spaces as explicit boundaries. An ASCII
// capital also opens a word. Preserve other punctuation and non-ASCII text.
const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const lower = upper.toLowerCase();
function convertCase(snake) {
  const name = snake ? 'snake' : 'camel';
  return {
    javascript: `function ${name}(text) {
  const upper = "${upper}";
  const lower = "${lower}";
  let output = "";
  let split = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const ch = ut_scalar_at(text, i);
    if (ut_scalar_compare(ch, "_") === 0 || ut_scalar_compare(ch, "-") === 0 || ut_scalar_compare(ch, " ") === 0) {
      split = 1;
    } else {
      let j = 0;
      while (j < 26 && ut_scalar_compare(ch, ut_scalar_at(upper, j)) !== 0 && ut_scalar_compare(ch, ut_scalar_at(lower, j)) !== 0) {
        j++;
      }
      if (j < 26 && ut_scalar_compare(ch, ut_scalar_at(upper, j)) === 0) {
        split = 1;
      }
      ${snake ? 'if (split === 1 && ut_scalar_length(output) > 0) {\n        output += "_";\n      }\n      ' : ''}if (j === 26) {
        output += ch;
      } ${snake ? '' : 'else if (split === 1 && ut_scalar_length(output) > 0) {\n        output += ut_scalar_at(upper, j);\n      } '}else {
        output += ut_scalar_at(lower, j);
      }
      split = 0;
    }
  }
  return output;
}`,
    python: `def ${name}(text):
    upper = "${upper}"
    lower = "${lower}"
    result = ""
    boundary = 0
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text, i)
        if c == "-" or c == "_" or c == " ":
            boundary = 1
        else:
            small = c
            ${snake ? '' : 'big = c\n            '}for k in range(26):
                if c == ut_scalar_at(upper, k):
                    small = ut_scalar_at(lower, k)
                    boundary = 1
            ${snake ? '' : '    if c == ut_scalar_at(lower, k):\n                    big = ut_scalar_at(upper, k)\n            '}${snake ? 'if boundary == 1 and result != "":\n                result += "_"\n            result += small' : 'if boundary == 1 and result != "":\n                result += big\n            else:\n                result += small'}
            boundary = 0
    return result`,
    go: `func ${name}(text string) string {
    lower := "${lower}"
    upper := "${upper}"
    result := ""
    start := 0
    for i := 0; i < ut_scalar_length(text); i++ {
        ch := ut_scalar_at(text, i)
        if ch == " " || ch == "-" || ch == "_" {
            start = 1
        } else {
            k := 0
            for k < 26 && ch != ut_scalar_at(lower, k) && ch != ut_scalar_at(upper, k) {
                k++
            }
            if k < 26 && ch == ut_scalar_at(upper, k) {
                start = 1
            }
            ${snake ? 'if start == 1 && result != "" {\n                result += "_"\n            }\n            ' : ''}if k >= 26 {
                result += ch
            } ${snake ? '' : 'else if start == 1 && result != "" {\n                result += ut_scalar_at(upper, k)\n            } '}else {
                result += ut_scalar_at(lower, k)
            }
            start = 0
        }
    }
    return result
}`,
    rust: `fn ${name}(text: &str) -> String {
    let lower = "${lower}";
    let upper = "${upper}";
    let size = ut_scalar_length(text);
    let mut result = String::new();
    let mut boundary = 0;
    for i in 0..size {
        let c = ut_scalar_at(text, i);
        if c == "_" || c == " " || c == "-" {
            boundary = 1;
        } else {
            let mut index = 26;
            for k in 0..26 {
                if c == ut_scalar_at(upper, k) {
                    index = k;
                    boundary = 1;
                } else if c == ut_scalar_at(lower, k) {
                    index = k;
                }
            }
            ${snake ? 'if boundary == 1 && ut_scalar_length(&result) > 0 {\n                result.push_str("_");\n            }\n            ' : ''}if index == 26 {
                result.push_str(&c);
            } ${snake ? '' : 'else if boundary == 1 && ut_scalar_length(&result) > 0 {\n                result.push_str(&ut_scalar_at(upper, index));\n            } '}else {
                result.push_str(&ut_scalar_at(lower, index));
            }
            boundary = 0;
        }
    }
    return result;
}`,
  };
}

const snake = convertCase(true);
const camel = convertCase(false);
const naming = withText({
  pageid: 14027,
  revision: 416184,
  name: ['snake', 'camel'],
  inputs: [
    'snakeCase',
    'snake_case',
    'variable_10_case',
    'variable10Case',
    'ɛrgo rE tHis',
    'hurry-up-joe!',
    'c://my-docs/happy_Flag-Day/12.doc',
    '  spaces  ',
    '',
    'ABC',
  ].map((s) => [s]),
  expected: [
    'snake_case',
    'snakeCase',
    'snake_case',
    'snakeCase',
    'variable_10_case',
    'variable10Case',
    'variable10_case',
    'variable10Case',
    'ɛrgo_r_e_t_his',
    'ɛrgoRETHis',
    'hurry_up_joe!',
    'hurryUpJoe!',
    'c://my_docs/happy_flag_day/12.doc',
    'c://myDocs/happyFlagDay/12.doc',
    'spaces',
    'spaces',
    '',
    '',
    'a_b_c',
    'aBC',
  ],
  ...Object.fromEntries(
    Object.keys(snake).map((lang) => [lang, `${snake[lang]}\n\n${camel[lang]}`])
  ),
});
export const textFields = [interpolate, escaped, wrap, naming];
