import { withText } from './strings.mjs';

const alphabet = 'abcdefghijklmnopqrstuvwxyz';
const samples = [
  'broood',
  'bananaaa',
  'hiphophiphop',
  '',
  'z',
  'aazaa',
  alphabet,
];
const front = withText({
  pageid: 10165,
  revision: 420475,
  name: 'move_front',
  inputs: samples.map((word) => [word]),
  expected: samples.map((word) => {
    const symbols = [...alphabet];
    const positions = [...word].map((letter) => {
      const i = symbols.indexOf(letter);
      symbols.unshift(...symbols.splice(i, 1));
      return i;
    });
    return [word, ...positions, word, 'OK'].join(' ');
  }),
  javascript: `function move_front(word) {
  const size = ut_scalar_length(word);
  const codes = new Array(size).fill(0);
  let output = word;
  let decoded = "";
  for (let phase = 0; phase < 2; phase++) {
    let table = "${alphabet}";
    for (let i = 0; i < size; i++) {
      let pos = codes[i];
      if (phase === 0) {
        while (ut_scalar_at(table, pos) !== ut_scalar_at(word, i)) {
          pos++;
        }
        codes[i] = pos;
        output = \`\${output} \${pos}\`;
      } else {
        decoded += ut_scalar_at(table, pos);
      }
      table = ut_scalar_at(table, pos) + ut_scalar_slice(table, 0, pos) + ut_scalar_slice(table, pos + 1, 26);
    }
  }
  if (decoded !== word) {
    return "failed";
  }
  return output + " " + decoded + " OK";
}`,
  python: `def move_front(word):
    size = ut_scalar_length(word)
    codes = [0] * size
    output = word
    decoded = ""
    for phase in range(2):
        table = "${alphabet}"
        for i in range(size):
            pos = codes[i]
            if phase == 0:
                while ut_scalar_at(table, pos) != ut_scalar_at(word, i):
                    pos += 1
                codes[i] = pos
                output = f"{output} {pos}"
            else:
                decoded += ut_scalar_at(table, pos)
            table = ut_scalar_at(table, pos) + ut_scalar_slice(table, 0, pos) + ut_scalar_slice(table, pos + 1, 26)
    if decoded != word:
        return "failed"
    return output + " " + decoded + " OK"`,
  go: `func move_front(word string) string {
  size := ut_scalar_length(word)
  codes := make([]int, size)
  output := word
  decoded := ""
  for phase := 0; phase < 2; phase++ {
    table := "${alphabet}"
    for i := 0; i < size; i++ {
      pos := codes[i]
      if phase == 0 {
        for ut_scalar_at(table, pos) != ut_scalar_at(word, i) {
          pos++
        }
        codes[i] = pos
        output = fmt.Sprintf("%v %v", output, pos)
      } else {
        decoded += ut_scalar_at(table, pos)
      }
      table = ut_scalar_at(table, pos) + ut_scalar_slice(table, 0, pos) + ut_scalar_slice(table, pos + 1, 26)
    }
  }
  if decoded != word {
    return "failed"
  }
  return output + " " + decoded + " OK"
}`,
  rust: `fn move_front(word: &str) -> String {
  let size = ut_scalar_length(word);
  let mut codes = vec![0; size as usize];
  let mut output = String::from(word);
  let mut decoded = String::new();
  for phase in 0..2 {
    let mut table = String::from("${alphabet}");
    for i in 0..size {
      let mut pos = codes[i as usize];
      if phase == 0 {
        while ut_scalar_at(&table, pos) != ut_scalar_at(word, i) {
          pos += 1;
        }
        codes[i as usize] = pos;
        output = format!("{} {}", output, pos);
      } else {
        decoded.push_str(&ut_scalar_at(&table, pos));
      }
      table = format!("{}{}{}", ut_scalar_at(&table, pos), ut_scalar_slice(&table, 0, pos), ut_scalar_slice(&table, pos + 1, 26));
    }
  }
  if decoded != word {
    return String::from("failed");
  }
  return format!("{} {} OK", output, decoded);
}`,
});

// Interpret the input and both results as MSB-first binary numerals.
const bits = Array.from({ length: 32 }, (_, n) =>
  n.toString(2).padStart(5, '0')
);
const gray = withText({
  pageid: 6797,
  revision: 419043,
  name: 'show_gray',
  inputs: bits.map((b) => [b]),
  expected: bits.map((b, n) =>
    [b, (n ^ (n >> 1)).toString(2).padStart(5, '0'), b].join(' ')
  ),
  javascript: `function encode(binary) {
  let prev = "0";
  let out = "";
  for (let i = 0; i < ut_scalar_length(binary); i++) {
    const bit = ut_scalar_at(binary, i);
    if (bit === prev) {
      out += "0";
    } else {
      out += "1";
    }
    prev = bit;
  }
  return out;
}

function decode(gray) {
  let bit = "0";
  let out = "";
  for (let i = 0; i < ut_scalar_length(gray); i++) {
    if (ut_scalar_at(gray, i) === bit) {
      bit = "0";
    } else {
      bit = "1";
    }
    out += bit;
  }
  return out;
}

function show_gray(binary) {
  const code = encode(binary);
  return binary + " " + code + " " + decode(code);
}`,
  python: `def encode(binary):
    prev = "0"
    out = ""
    for i in range(ut_scalar_length(binary)):
        bit = ut_scalar_at(binary, i)
        if bit == prev:
            out += "0"
        else:
            out += "1"
        prev = bit
    return out

def decode(gray):
    bit = "0"
    out = ""
    for i in range(ut_scalar_length(gray)):
        if ut_scalar_at(gray, i) == bit:
            bit = "0"
        else:
            bit = "1"
        out += bit
    return out

def show_gray(binary):
    code = encode(binary)
    return binary + " " + code + " " + decode(code)`,
  go: `func encode(binary string) string {
  prev := "0"
  out := ""
  for i := 0; i < ut_scalar_length(binary); i++ {
    bit := ut_scalar_at(binary, i)
    if bit == prev {
      out += "0"
    } else {
      out += "1"
    }
    prev = bit
  }
  return out
}

func decode(gray string) string {
  bit := "0"
  out := ""
  for i := 0; i < ut_scalar_length(gray); i++ {
    if ut_scalar_at(gray, i) == bit {
      bit = "0"
    } else {
      bit = "1"
    }
    out += bit
  }
  return out
}

func show_gray(binary string) string {
  code := encode(binary)
  return binary + " " + code + " " + decode(code)
}`,
  rust: `fn encode(binary: &str) -> String {
  let mut prev = String::from("0");
  let mut out = String::new();
  for i in 0..ut_scalar_length(binary) {
    let bit = ut_scalar_at(binary, i);
    if bit == prev {
      out.push_str("0");
    } else {
      out.push_str("1");
    }
    prev = bit;
  }
  return out;
}

fn decode(gray: &str) -> String {
  let mut bit = String::from("0");
  let mut out = String::new();
  for i in 0..ut_scalar_length(gray) {
    if ut_scalar_at(gray, i) == bit {
      bit = String::from("0");
    } else {
      bit = String::from("1");
    }
    out.push_str(&bit);
  }
  return out;
}

fn show_gray(binary: &str) -> String {
  let code = encode(binary);
  return format!("{} {} {}", binary, code, decode(&code));
}`,
});

const animals =
  'Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(
    ' '
  );
const elements = 'Wood Fire Earth Metal Water'.split(' ');
const years = [
  1, 1924, 1983, 1984, 1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993,
  1994, 1995, 2025, 2043, 2044,
];
const zodiac = withText({
  pageid: 11571,
  revision: 418264,
  name: 'zodiac',
  textLists: true,
  inputs: years.map((y) => [y, animals, elements]),
  expected: [
    'Rooster yin Metal 辛酉',
    'Rat yang Wood 甲子',
    'Pig yin Water 癸亥',
    'Rat yang Wood 甲子',
    'Ox yin Wood 乙丑',
    'Tiger yang Fire 丙寅',
    'Rabbit yin Fire 丁卯',
    'Dragon yang Earth 戊辰',
    'Snake yin Earth 己巳',
    'Horse yang Metal 庚午',
    'Goat yin Metal 辛未',
    'Monkey yang Water 壬申',
    'Rooster yin Water 癸酉',
    'Dog yang Wood 甲戌',
    'Pig yin Wood 乙亥',
    'Snake yin Wood 乙巳',
    'Pig yin Water 癸亥',
    'Rat yang Wood 甲子',
  ],
  javascript: `function zodiac(year, animals, elements) {
  const pos = (year + 56) % 60;
  let aspect = "yang";
  if (pos % 2 === 1) {
    aspect = "yin";
  }
  const name = ut_scalar_at("甲乙丙丁戊己庚辛壬癸", pos % 10) + ut_scalar_at("子丑寅卯辰巳午未申酉戌亥", pos % 12);
  return animals[pos % 12] + " " + aspect + " " + elements[Math.floor(pos / 2) % 5] + " " + name;
}`,
  python: `def zodiac(year, animals, elements):
    pos = (year + 56) % 60
    aspect = "yang"
    if pos % 2 == 1:
        aspect = "yin"
    name = ut_scalar_at("甲乙丙丁戊己庚辛壬癸", pos % 10) + ut_scalar_at("子丑寅卯辰巳午未申酉戌亥", pos % 12)
    return animals[pos % 12] + " " + aspect + " " + elements[pos // 2 % 5] + " " + name`,
  go: `func zodiac(year int, animals []string, elements []string) string {
  pos := (year + 56) % 60
  aspect := "yang"
  if pos % 2 == 1 {
    aspect = "yin"
  }
  name := ut_scalar_at("甲乙丙丁戊己庚辛壬癸", pos % 10) + ut_scalar_at("子丑寅卯辰巳午未申酉戌亥", pos % 12)
  return animals[pos % 12] + " " + aspect + " " + elements[pos / 2 % 5] + " " + name
}`,
  rust: `fn zodiac(year: i64, animals: Vec<String>, elements: Vec<String>) -> String {
  let pos = (year + 56) % 60;
  let mut aspect = String::from("yang");
  if pos % 2 == 1 {
    aspect = String::from("yin");
  }
  let name = format!("{}{}", ut_scalar_at("甲乙丙丁戊己庚辛壬癸", pos % 10), ut_scalar_at("子丑寅卯辰巳午未申酉戌亥", pos % 12));
  return format!("{} {} {} {}", animals[(pos % 12) as usize], aspect, elements[(pos / 2 % 5) as usize], name);
}`,
});
export const symbolOrders = [front, gray, zodiac];
