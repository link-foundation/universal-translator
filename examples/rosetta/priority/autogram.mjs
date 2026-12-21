import { units, amounts } from './cardinals.mjs';
import { withText } from './strings.mjs';

// The eight test sentences are from the Rosetta Code contributors,
// https://rosettacode.org/wiki/Autogram_checker?oldid=420370.
// Keep the original punctuation. Its frequency is significant in 3 and 7.
const sentences = [
  "This sentence employs two a's, two c's, two d's, twenty-eight e's, five f's, three g's, eight h's, eleven i's, three l's, two m's, thirteen n's, nine o's, two p's, five r's, twenty-five s's, twenty-three t's, six v's, ten w's, two x's, five y's, and one z.",
  "This sentence employs two a's, two c's, two d's, twenty eight e's, five f's, three g's, eight h's, eleven i's, three l's, two m's, thirteen n's, nine o's, two p's, five r's, twenty five s's, twenty three t's, six v's, ten w's, two x's, five y's, and one z.",
  "Only the fool would take trouble to verify that his sentence was composed of ten a's, three b's, four c's, four d's, forty-six e's, sixteen f's, four g's, thirteen h's, fifteen i's, two k's, nine l's, four m's, twenty-five n's, twenty-four o's, five p's, sixteen r's, forty-one s's, thirty-seven t's, ten u's, eight v's, eight w's, four x's, eleven y's, twenty-seven commas, twenty-three apostrophes, seven hyphens and, last but not least, a single !",
  'This pangram contains four as, one b, two cs, one d, thirty es, six fs, five gs, seven hs, eleven is, one j, one k, two ls, two ms, eighteen ns, fifteen os, two ps, one q, five rs, twenty-seven ss, eighteen ts, two us, seven vs, eight ws, two xs, three ys, & one z.',
  "This sentence contains one hundred and ninety-seven letters: four a's, one b, three c's, five d's, thirty-four e's, seven f's, one g, six h's, twelve i's, three l's, twenty-six n's, ten o's, ten r's, twenty-nine s's, nineteen t's, six u's, seven v's, four w's, four x's, five y's, and one z.",
  "Thirteen e's, five f's, two g's, five h's, eight i's, two l's, three n's, six o's, six r's, twenty s's, twelve t's, three u's, four v's, six w's, four x's, two y's.",
  "Fifteen e's, seven f's, four g's, six h's, eight i's, four n's, five o's, six r's, eighteen s's, eight t's, four u's, three v's, two w's, three x's.",
  "Sixteen e's, five f's, three g's, six h's, nine i's, five n's, four o's, six r's, eighteen s's, eight t's, three u's, three v's, two w's, four z's.",
];
const numbers = [...units.slice(0, 28), 'single'];
const values = [...amounts.slice(0, 28), 1];
const alphabet = 'abcdefghijklmnopqrstuvwxyz';
const lower = `${alphabet},-'!`;
const upper = lower.toUpperCase();
const symbols = [...alphabet, 'comma', 'hyphen', 'apostrophe', '!'];
const trials = [
  ...sentences.map((line, i) => [line, Number(i === 2 || i === 6)]),
  [sentences[6], 0],
  [sentences[5].toUpperCase(), 0],
  [sentences[2].replace('single', 'two'), 1],
  [sentences[4].replace('one b', 'one c'), 0],
  [sentences[4].replace('one b', 'two b'), 0],
  [sentences[2].replace('single !', 'single!'), 1],
  [`${sentences[2]}!`, 1],
  ['', 0],
];

export const autogram = withText({
  pageid: 14304,
  revision: 420370,
  name: 'autogram',
  textLists: [2, 4],
  inputs: trials.map(([line, mode]) => [line, mode, numbers, values, symbols]),
  expected: [1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0],
  javascript: `function autogram(line, punctuation, names, values, symbols) {
  const lower = ut_scalar_characters("${lower}");
  const upper = ut_scalar_characters("${upper}");
  const balance = new Array(symbols.length).fill(0);
  const input = ut_scalar_characters(line + " ");
  let word = "";
  let amount = 0;
  let claims = 0;
  for (let i = 0; i < input.length; i++) {
    let k = 0;
    while (k < lower.length && input[i] !== lower[k] && input[i] !== upper[k]) k++;
    if (k < lower.length) balance[k]++;
    if (k < 26) {
      word += lower[k];
    } else if (input[i] !== "'" && word !== "") {
      let n = 0;
      while (n < names.length && names[n] !== word) n++;
      if (n < names.length) {
        amount += values[n];
      } else {
        if (amount > 0) {
          for (let j = 0; j < symbols.length; j++) {
            if (word === symbols[j] || word === symbols[j] + "s") {
              balance[j] -= amount;
              claims++;
            }
          }
        }
        amount = 0;
      }
      word = "";
    }
    if (input[i] === "!") word = "!";
  }
  if (claims === 0) return 0;
  for (let i = 0; i < 26 + punctuation * 4; i++) {
    if (balance[i] !== 0) return 0;
  }
  return 1;
}`,
  python: `def autogram(line, punctuation, names, values, symbols):
    alphabet = ut_scalar_characters("${lower}")
    capitals = ut_scalar_characters("${upper}")
    counts = [0] * (len(symbols))
    claims = [0] * (len(symbols))
    phrase = ""
    for c in ut_scalar_characters(line):
        index = len(alphabet) - 1
        while index >= 0 and c != alphabet[index] and c != capitals[index]:
            index -= 1
        if index >= 0:
            counts[index] += 1
        if index >= 0 and index < 26:
            phrase += alphabet[index]
        elif c == "!":
            phrase += " ! "
        elif c != "'":
            phrase += " "
    token = ""
    value = 0
    for ch in ut_scalar_characters(phrase + " "):
        if ch != " ":
            token += ch
        elif token != "":
            found = 0
            for i in range(len(names)):
                if names[i] == token:
                    value += values[i]
                    found = 1
            if found == 0:
                for j in range(len(symbols)):
                    if token == symbols[j] or token == symbols[j] + "s":
                        claims[j] += value
                value = 0
            token = ""
    total = 0
    for pos in range(26 + 4 * punctuation):
        total += claims[pos]
        if counts[pos] != claims[pos]:
            return 0
    if total > 0:
        return 1
    return 0`,
  go: `func autogram(line string, punctuation int, names []string, values []int, symbols []string) int {
    keys := ut_scalar_characters("${upper}")
    chars := ut_scalar_characters("${lower}")
    length := 26 + 4 * punctuation
    seen := make([]int, length)
    stated := make([]int, length)
    term := ""
    number := 0
    for _, c := range ut_scalar_characters(line + " ") {
        pos := len(keys)
        for k := 0; k < len(keys); k++ {
            if c == keys[k] || c == chars[k] {
                pos = k
            }
        }
        if pos < length {
            seen[pos]++
        }
        if pos < 26 {
            term += chars[pos]
        } else if c != "'" && term != "" {
            at := len(names) - 1
            for at >= 0 && names[at] != term {
                at--
            }
            if at < 0 {
                for j := 0; j < length; j++ {
                    if term == symbols[j] || term == symbols[j] + "s" {
                        stated[j] += number
                    }
                }
                number = 0
            } else {
                number += values[at]
            }
            term = ""
        }
        if c == "!" {
            term = "!"
        }
    }
    valid := 0
    for j := length - 1; j >= 0; j-- {
        if seen[j] != stated[j] {
            return 0
        }
        if stated[j] > 0 {
            valid = 1
        }
    }
    return valid
}`,
  rust: `fn autogram(line: &str, punctuation: i64, names: Vec<String>, values: Vec<i64>, symbols: Vec<String>) -> i64 {
    let small = ut_scalar_characters("${lower}");
    let large = ut_scalar_characters("${upper}");
    let mut counts = vec![0; symbols.len()];
    let mut word = String::new();
    let mut number = 0;
    let mut entries = 0;
    let input = format!("{} ", line);
    for c in ut_scalar_characters(&input) {
        let mut i: i64 = 0;
        while i < small.len() as i64 && c != small[i as usize] && c != large[i as usize] {
            i += 1;
        }
        if i < small.len() as i64 {
            counts[i as usize] += 1;
        }
        if i < 26 {
            word.push_str(&small[i as usize]);
        } else if c != "'" && word != "" {
            let mut quantity = 0;
            for k in 0..names.len() as i64 {
                if word == names[k as usize] {
                    quantity = values[k as usize];
                }
            }
            if quantity > 0 {
                number += quantity;
            } else {
                for k in 0..symbols.len() as i64 {
                    if word == symbols[k as usize] || word == format!("{}s", symbols[k as usize]) {
                        counts[k as usize] -= number;
                        entries += number;
                    }
                }
                number = 0;
            }
            word = String::new();
        }
        if c == "!" {
            word.push_str("!");
        }
    }
    if entries == 0 {
        return 0;
    }
    for k in 0..26 + 4 * punctuation {
        if counts[k as usize] != 0 {
            return 0;
        }
    }
    return 1;
}`,
});
