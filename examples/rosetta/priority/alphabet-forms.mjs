import { withText } from './strings.mjs';

// C0 names in code-point order. DEL is separated from C0 by the
// printable block. The lookup also handles a non-control name.
const names =
  'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US DEL'.split(
    ' '
  );
const entries = names.map((c) => JSON.stringify(c)).join(', ');
const controls = {
  pageid: 18523,
  revision: 420564,
  name: 'control_code',
  inputs: [...names, 'SPACE'].map((s) => [s]),
  expected: [...Array.from({ length: 32 }, (_, i) => i), 127, -1],
  javascript: `function control_code(query) {
  const names = [${entries}];
  for (let i = 0; i < names.length; i++) {
    if (names[i] === query) {
      if (i === 32) {
        return 127;
      }
      return i;
    }
  }
  return -1;
}`,
  python: `def control_code(query):
    names = [${entries}]
    if names[32] == query:
        return 127
    for code in range(32):
        if names[code] == query:
            return code
    return -1`,
  go: `func control_code(query string) int {
    names := []string{${entries}}
    pos := 0
    for pos < len(names) && names[pos] != query {
        pos++
    }
    if pos == len(names) {
        return -1
    }
    if pos < 32 {
        return pos
    }
    return 127
}`,
  rust: `fn control_code(query: &str) -> i64 {
    let names = vec![${names.map((c) => `String::from(${JSON.stringify(c)})`).join(', ')}];
    let mut result = -1;
    for i in 0..33 {
        if names[i as usize] == query {
            result = i;
        }
    }
    if result == 32 {
        result = 127;
    }
    return result;
}`,
};

const singers = [
  'Gary',
  'Earl',
  'Billy',
  'Felix',
  'Mary',
  'Annie',
  'Isaac',
  'Owen',
  'Una',
  'Z',
  'max',
];
const song = withText({
  pageid: 11893,
  revision: 417681,
  name: 'verse',
  inputs: singers.map((s) => [s]),
  expected: singers.map((name) => {
    const first = name[0].toLowerCase();
    const tail = name.slice(1);
    const rhyme = (c) =>
      (first === c ? '' : c) + ('aeiou'.includes(first) ? first : '') + tail;
    return [
      `${name}, ${name}, bo-${rhyme('b')}`,
      `Banana-fana fo-${rhyme('f')}`,
      `Fee-fi-mo-${rhyme('m')}`,
      `${name}!`,
    ].join('\n');
  }),
  javascript: `function verse(name) {
  const first = ut_scalar_at(name, 0);
  let tail = ut_scalar_slice(name, 1, ut_scalar_length(name));
  for (let i = 0; i < 10; i++) {
    if (first === ut_scalar_at("AEIOUaeiou", i)) {
      tail = ut_scalar_at("aeiouaeiou", i) + tail;
    }
  }
  let out = name + ", " + name + ", bo-";
  if (first !== "B" && first !== "b") {
    out += "b";
  }
  out += tail;
  out += "\\nBanana-fana fo-";
  if (first !== "F" && first !== "f") {
    out += "f";
  }
  out += tail;
  out += "\\nFee-fi-mo-";
  if (first !== "M" && first !== "m") {
    out += "m";
  }
  out += tail;
  out += "\\n";
  out += name;
  out += "!";
  return out;
}`,
  python: `def verse(name):
    initial = ut_scalar_at(name, 0)
    tail = ut_scalar_slice(name, 1, ut_scalar_length(name))
    for k in range(8):
        if initial == ut_scalar_at("AEIOUBFM", k):
            initial = ut_scalar_at("aeioubfm", k)
    for i in range(5):
        if initial == ut_scalar_at("aeiou", i):
            tail = initial + tail
    result = name + ", " + name + ", bo-"
    for j in range(3):
        if j == 1:
            result += "\\nBanana-fana fo-"
        if j == 2:
            result += "\\nFee-fi-mo-"
        letter = ut_scalar_at("bfm", j)
        if initial != letter:
            result += letter
        result += tail
    return result + "\\n" + name + "!"`,
  go: `func verse(name string) string {
    initial := ut_scalar_at(name, 0)
    rest := ut_scalar_slice(name, 1, ut_scalar_length(name))
    for i := 0; i < 5; i++ {
        vowel := ut_scalar_at("aeiou", i)
        if initial == vowel || initial == ut_scalar_at("AEIOU", i) {
            rest = vowel + rest
        }
    }
    b := "b"
    f := "f"
    m := "m"
    if initial == "B" || initial == "b" {
        b = ""
    }
    if initial == "F" || initial == "f" {
        f = ""
    }
    if initial == "M" || initial == "m" {
        m = ""
    }
    return name + ", " + name + ", bo-" + b + rest + "\\nBanana-fana fo-" + f + rest + "\\nFee-fi-mo-" + m + rest + "\\n" + name + "!"
}`,
  rust: `fn verse(name: &str) -> String {
    let c = ut_scalar_at(name, 0);
    let mut ending = String::new();
    for i in 0..10 {
        if c == ut_scalar_at("aeiouAEIOU", i) {
            ending.push_str(&ut_scalar_at("aeiou", i % 5));
        }
    }
    ending.push_str(&ut_scalar_slice(name, 1, ut_scalar_length(name)));
    let mut result = String::from(name);
    result.push_str(", ");
    result.push_str(name);
    result.push_str(", bo-");
    for j in 0..3 {
        if j == 1 {
            result.push_str("\\nBanana-fana fo-");
        }
        if j == 2 {
            result.push_str("\\nFee-fi-mo-");
        }
        if c != ut_scalar_at("BFM", j) && c != ut_scalar_at("bfm", j) {
            result.push_str(&ut_scalar_at("bfm", j));
        }
        result.push_str(&ending);
    }
    result.push_str("\\n");
    result.push_str(name);
    result.push_str("!");
    return result;
}`,
});

// Map the task's English spellings, preferring digraphs. Preserve
// punctuation and use the case of the first letter of each spelling.
const phrases = [
  'I was looking at some rhododendrons in my back garden,\ndressed in my khaki shorts, when the telephone rang.\n\nAs I answered it, I cheerfully glimpsed that the July sun\ncaused a fragment of black pine wax to ooze on the velvet quilt\nlaying in my patio.',
  'The quick brown fox jumped over the lazy dog.',
  'sphinx of black quartz, judge my vow.',
  'EE oo TH CH kh CK Rh PH PS sS s. as, grass!',
  'aBcDeFgHiJkLmNoPqRsTuVwXyZ',
  '',
];
const spellings = {
  α: 'a',
  β: 'bv',
  γ: 'g',
  δ: 'd',
  ε: 'e',
  ζ: 'z',
  η: 'h',
  ι: 'ij',
  κ: 'ckq',
  λ: 'l',
  μ: 'm',
  ν: 'n',
  ξ: 'x',
  ο: 'o',
  π: 'p',
  ρ: 'r',
  σ: 's',
  τ: 't',
  υ: 'uy',
  φ: 'f',
  ω: 'w',
};
const letters = Object.fromEntries(
  Object.entries(spellings).flatMap(([g, s]) => [...s].map((c) => [c, g]))
);
const pairs = {
  th: 'θ',
  ee: 'η',
  ck: 'κ',
  oo: 'ω',
  rh: 'ρ',
  ph: 'φ',
  ch: 'χ',
  kh: 'χ',
  ps: 'ψ',
};
// Rust encodes each pair as 26 * first + second (zero-based),
// in th, ee, ck, oo, rh, ph, ch, kh, ps order.
const greek = withText({
  pageid: 14298,
  revision: 417690,
  name: 'greek',
  inputs: phrases.map((text) => [text]),
  expected: phrases.map((s) =>
    s.replace(/th|ee|ck|oo|rh|ph|ch|kh|ps|[a-z]/gi, (word, i) => {
      const token = word.toLowerCase();
      const g = pairs[token] ?? letters[token];
      if (word === 's' && !/[a-z]/i.test(s.charAt(i + 1))) {
        return 'ς';
      }
      return word[0] === token[0] ? g : g.toUpperCase();
    })
  ),
  javascript: `function latin(c) {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < 52; i++) {
    if (ut_scalar_at(alphabet, i) === c) {
      return i;
    }
  }
  return -1;
}

function greek(text) {
  const symbols = "αβκδεφγηιικλμνοπκρστυβωξυζΑΒΚΔΕΦΓΗΙΙΚΛΜΝΟΠΚΡΣΤΥΒΩΞΥΖ";
  let out = "";
  let pos = 0;
  const n = ut_scalar_length(text);
  while (pos < n) {
    const c = ut_scalar_at(text, pos);
    const index = latin(c);
    pos++;
    if (index < 0) {
      out += c;
    } else {
      let next = -1;
      if (pos < n) {
        next = latin(ut_scalar_at(text, pos));
      }
      let letter = ut_scalar_at(symbols, index);
      if (next >= 0) {
        const lower = "abcdefghijklmnopqrstuvwxyz";
        const key = ut_scalar_at(lower, index % 26) + ut_scalar_at(lower, next % 26);
        for (let j = 0; j < 9; j++) {
          if (ut_scalar_slice("chckeekhoophpsrhth", 2 * j, 2 * j + 2) === key) {
            letter = ut_scalar_at("χκηχωφψρθΧΚΗΧΩΦΨΡΘ", j + 9 * Math.floor(index / 26));
            pos++;
          }
        }
      } else if (c === "s") {
        letter = "ς";
      }
      out += letter;
    }
  }
  return out;
}`,
  python: `def greek(text):
    latin = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    symbols = "αβκδεφγηιικλμνοπκρστυβωξυζΑΒΚΔΕΦΓΗΙΙΚΛΜΝΟΠΚΡΣΤΥΒΩΞΥΖ"
    n = ut_scalar_length(text)
    positions = [0] * (n + 1)
    for k in range(n):
        pos = 0
        while pos < 52 and ut_scalar_at(latin, pos) != ut_scalar_at(text, k):
            pos += 1
        positions[k] = pos
    positions[n] = 52
    result = ""
    i = 0
    while i < n:
        idx = positions[i]
        following = positions[i + 1]
        if idx == 52:
            result += ut_scalar_at(text, i)
        elif idx == 18 and following == 52:
            result += "ς"
        else:
            g = ut_scalar_at(symbols, idx)
            if following < 52:
                for j in range(9):
                    if ut_scalar_at("tecorpckp", j) == ut_scalar_at(latin, idx % 26) and ut_scalar_at("hekohhhhs", j) == ut_scalar_at(latin, following % 26):
                        g = ut_scalar_at("θηκωρφχχψΘΗΚΩΡΦΧΧΨ", j + (idx // 26) * 9)
                        i += 1
            result += g
        i += 1
    return result`,
  go: `func latin(c string) int {
    alphabet := "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    i := 0
    for i < 52 && ut_scalar_at(alphabet, i) != c {
        i++
    }
    return i
}

func greek(text string) string {
    singles := "αβκδεφγηιικλμνοπκρστυβωξυζΑΒΚΔΕΦΓΗΙΙΚΛΜΝΟΠΚΡΣΤΥΒΩΞΥΖ"
    pairs := "theeckoorhphchkhps"
    lower := "abcdefghijklmnopqrstuvwxyz"
    n := ut_scalar_length(text)
    result := ""
    i := 0
    for i < n {
        c := ut_scalar_at(text, i)
        x := latin(c)
        i++
        if x == 52 {
            result += c
        } else {
            y := 52
            if i < n {
                y = latin(ut_scalar_at(text, i))
            }
            letter := ut_scalar_at(singles, x)
            if y == 52 && c == "s" {
                letter = "ς"
            }
            if y < 52 {
                token := ut_scalar_at(lower, x % 26) + ut_scalar_at(lower, y % 26)
                j := 0
                for j < 18 && ut_scalar_slice(pairs, j, j + 2) != token {
                    j += 2
                }
                if j < 18 {
                    letter = ut_scalar_at("θηκωρφχχψΘΗΚΩΡΦΧΧΨ", j / 2 + (x / 26) * 9)
                    i++
                }
            }
            result += letter
        }
    }
    return result
}`,
  rust: `fn latin(c: &str) -> i64 {
    for k in 0..52 {
        if ut_scalar_at("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ", k) == c {
            return k;
        }
    }
    return -1;
}

fn greek(text: &str) -> String {
    let n = ut_scalar_length(text);
    let mut pos = 0;
    let mut out = String::new();
    while pos < n {
        let c = ut_scalar_at(text, pos);
        let x = latin(&c);
        pos += 1;
        if x < 0 {
            out.push_str(&c);
        } else {
            let mut glyph = ut_scalar_at("αβκδεφγηιικλμνοπκρστυβωξυζΑΒΚΔΕΦΓΗΙΙΚΛΜΝΟΠΚΡΣΤΥΒΩΞΥΖ", x);
            let mut y = -1;
            if pos < n {
                y = latin(&ut_scalar_at(text, pos));
            }
            if y >= 0 {
                let key = (x % 26) * 26 + y % 26;
                let codes = vec![501, 108, 62, 378, 449, 397, 59, 267, 408];
                for j in 0..9 {
                    if key == codes[j as usize] {
                        glyph = ut_scalar_at("θηκωρφχχψΘΗΚΩΡΦΧΧΨ", j + (x / 26) * 9);
                        pos += 1;
                    }
                }
            } else if c == "s" {
                glyph = String::from("ς");
            }
            out.push_str(&glyph);
        }
    }
    return out;
}`,
});
export const alphabetForms = [controls, song, greek];
