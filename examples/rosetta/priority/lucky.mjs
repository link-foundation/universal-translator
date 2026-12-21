import { withText } from './strings.mjs';

// Invert the sieve for each rank. Undoing removal of every mth item
// shifts a zero-based index by floor(index / (m - 1)). Steps bigger
// than the requested rank do nothing until the rank grows.
export const lucky = withText({
  pageid: 9984,
  revision: 418664,
  runs: [
    [['1', '20'], '1 3 7 9 13 15 21 25 31 33 37 43 49 51 63 67 69 73 75 79'],
    [
      ['1', '20', 'EvenLUCKY'],
      '2 4 6 10 12 18 20 22 26 34 36 42 44 50 52 54 58 68 70 76',
    ],
    [['6000', '-6100', 'luCky'], '6009 6019 6031 6049 6055 6061 6079 6093'],
    [
      ['6000', '-6100', 'evenLucky'],
      '6018 6020 6022 6026 6036 6038 6050 6058 6074 6090 6092',
    ],
    [['10000'], '115591'],
    [['10000', ',', 'evenLucky'], '111842'],
    [['5', ',', 'lucky'], '13'],
    [['3', '5', 'LUCKY'], '7 9 13'],
    [['7', '-13'], '7 9 13'],
    [['4', '-6'], ''],
    [[], 'invalid'],
    [['1', '3', 'lucky', 'extra'], 'invalid'],
    [['2', ',', 'lukcy'], 'invalid'],
    [['0'], 'invalid'],
    [['-1'], 'invalid'],
    [['1', '-'], 'invalid'],
    [['2', '5x'], 'invalid'],
    [['5', '2'], 'invalid'],
    [['3', ','], 'invalid'],
  ].map(([args, line]) => ({ args, stdout: `${line}\n` })),
  javascript: `function lucky(first, last, byValue, even) {
  const values = new Array(last).fill(0);
  let stop = 1;
  let output = "";
  for (let i = 0; i < last; i++) {
    while (stop < i && values[stop] <= i + 1) stop++;
    let pos = i;
    for (let j = stop - 1; j >= 1; j--) {
      pos += Math.floor(pos / (values[j] - 1));
    }
    const value = pos * 2 + 1 + even;
    values[i] = value;
    let key = i + 1;
    if (byValue === 1) key = value;
    if (key > last) break;
    if (key >= first) {
      if (output !== "") output += " ";
      output = \`\${output}\${value}\`;
    }
  }
  return output;
}
function selection(args) {
  if (args.length < 1 || args.length > 3) return "invalid";
  let even = 0;
  if (args.length === 3) {
    const lower = ut_scalar_characters("evenlucky");
    const upper = ut_scalar_characters("EVENLUCKY");
    const word = ut_scalar_characters(args[2]);
    if (word.length !== 5 && word.length !== 9) return "invalid";
    if (word.length === 9) even = 1;
    for (let j = 0; j < word.length; j++) {
      const k = j + 9 - word.length;
      if (word[j] !== lower[k] && word[j] !== upper[k]) return "invalid";
    }
  }
  const numbers = new Array(2).fill(0);
  const digits = ut_scalar_characters("0123456789");
  let range = 0;
  for (let i = 0; i < 2; i++) {
    if (i === 1 && (args.length < 2 || (args.length === 3 && args[1] === ","))) {
      numbers[1] = numbers[0];
    } else {
      const input = ut_scalar_characters(args[i]);
      let start = 0;
      if (i === 1 && input.length > 0 && input[0] === "-") {
        start = 1;
        range = 1;
      }
      for (let n = start; n < input.length; n++) {
        let d = 0;
        while (d < 10 && digits[d] !== input[n]) d++;
        if (d === 10) return "invalid";
        numbers[i] = 10 * numbers[i] + d;
      }
      if (numbers[i] === 0) return "invalid";
    }
  }
  if (numbers[1] < numbers[0]) return "invalid";
  return lucky(numbers[0], numbers[1], range, even);
}
const argumentsList = process.argv.slice(2);
console.log(selection(argumentsList));`,
  python: `def lucky(low, high, values, start):
    seq = [0] * high
    result = ""
    for i in range(high):
        j = 1
        while j < i and seq[j] <= i + 1:
            j += 1
        rank = i + 1
        while j > 1:
            j -= 1
            rank += (rank - 1) // (seq[j] - 1)
        term = rank * 2 - 2 + start
        seq[i] = term
        if values == 1 and term > high:
            break
        if (values == 1 and term >= low) or (values == 0 and i + 1 >= low):
            if result != "":
                result += " "
            result = f"{result}{term}"
    return result

def selection(arguments):
    total = len(arguments)
    if total == 0 or total > 3:
        return "invalid"
    initial = 1
    if total == 3:
        lower = ut_scalar_characters("evenlucky")
        upper = ut_scalar_characters("EVENLUCKY")
        word = ut_scalar_characters(arguments[2])
        skip = 9 - len(word)
        if skip == 0:
            initial = 2
        elif skip != 4:
            return "invalid"
        for i in range(len(word)):
            if word[i] != lower[i + skip] and word[i] != upper[i + skip]:
                return "invalid"
    size = 2
    if total == 1 or (total == 3 and arguments[1] == ","):
        size = 1
    digits = ut_scalar_characters("0123456789")
    first = 0
    last = 0
    byvalue = 0
    for pos in range(size):
        chars = ut_scalar_characters(arguments[pos])
        last = 0
        if pos == 1 and len(chars) > 0 and chars[0] == "-":
            byvalue = 1
        for index in range(byvalue, len(chars)):
            digit = 9
            while digit >= 0 and digits[digit] != chars[index]:
                digit -= 1
            if digit < 0:
                return "invalid"
            last = 10 * last + digit
        if last == 0:
            return "invalid"
        if pos == 0:
            first = last
    if first > last:
        return "invalid"
    return lucky(first, last, byvalue, initial)

params = sys.argv[1:]
print(selection(params))`,
  go: `func lucky(first int, last int, rangeMode int, even int) string {
    terms := make([]int, last)
    line := ""
    active := 0
    for rank := 1; rank <= last; rank++ {
        for active + 1 < rank - 1 && terms[active + 1] <= rank {
            active++
        }
        index := rank - 1
        for k := active; k > 0; k-- {
            index += index / (terms[k] - 1)
        }
        value := 2 * index + even + 1
        terms[rank - 1] = value
        key := rank
        if rangeMode == 1 {
            key = value
        }
        if key > last {
            break
        }
        if key >= first {
            if line != "" {
                line += " "
            }
            line = fmt.Sprintf("%v%v",line,value)
        }
    }
    return line
}
func selection(args []string) string {
    if len(args) < 1 || len(args) > 3 {
        return "invalid"
    }
    even := 0
    if len(args) == 3 {
        name := ut_scalar_characters(args[2])
        small := ut_scalar_characters("evenlucky")
        big := ut_scalar_characters("EVENLUCKY")
        if len(name) == 9 {
            even = 1
        } else if len(name) != 5 {
            return "invalid"
        }
        for i := 0; i < len(name); i++ {
            pos := i + 4 - 4 * even
            if name[i] != small[pos] && name[i] != big[pos] {
                return "invalid"
            }
        }
    }
    bounds := make([]int, 2)
    digits := ut_scalar_characters("0123456789")
    mode := 0
    for j := 0; j < 2; j++ {
        if j == 1 && (len(args) == 1 || (len(args) == 3 && args[1] == ",")) {
            bounds[1] = bounds[0]
            break
        }
        word := ut_scalar_characters(args[j])
        for k := 0; k < len(word); k++ {
            if j == 1 && k == 0 && word[k] == "-" {
                mode = 1
            } else {
                d := 0
                for d < 10 && word[k] != digits[d] {
                    d++
                }
                if d == 10 {
                    return "invalid"
                }
                bounds[j] = bounds[j] * 10 + d
            }
        }
        if bounds[j] < 1 {
            return "invalid"
        }
    }
    if bounds[1] < bounds[0] {
        return "invalid"
    }
    return lucky(bounds[0], bounds[1], mode, even)
}
func main() {
    items := os.Args[1:]
    fmt.Println(selection(items))
}`,
  rust: `fn lucky(low: i64, high: i64, mode: i64, even: i64) -> String {
    let mut list = vec![0; high as usize];
    let mut out = String::new();
    let mut end: i64 = 1;
    for i in 0..high {
        while end < i && list[end as usize] <= i + 1 {
            end += 1;
        }
        let mut j = end;
        let mut index = i;
        while j > 1 {
            j -= 1;
            let block = list[j as usize] - 1;
            index += index / block;
        }
        let term = index * 2 + 1 + even;
        list[i as usize] = term;
        if mode == 1 && term > high {
            break;
        }
        if (mode == 0 && i + 1 >= low) || (mode == 1 && term >= low) {
            if out != "" {
                out.push_str(" ");
            }
            out = format!("{}{}",out,term);
        }
    }
    return out;
}
fn selection(args: Vec<String>) -> String {
    let count = args.len() as i64;
    if count < 1 || count > 3 {
        return String::from("invalid");
    }
    let mut even = 0;
    if count == 3 {
        let word = ut_scalar_characters(&args[2]);
        let small = ut_scalar_characters("evenlucky");
        let caps = ut_scalar_characters("EVENLUCKY");
        let size = word.len() as i64;
        if size == 9 {
            even = 1;
        } else if size != 5 {
            return String::from("invalid");
        }
        for k in 0..size {
            let at = 9 - size + k;
            if word[k as usize] != small[at as usize] && word[k as usize] != caps[at as usize] {
                return String::from("invalid");
            }
        }
    }
    let mut a = 0;
    let mut b = 0;
    let mut mode = 0;
    let digits = ut_scalar_characters("0123456789");
    for i in 0..2 {
        if i == 1 && (count == 1 || (count == 3 && args[1] == ",")) {
            break;
        }
        let input = ut_scalar_characters(&args[i as usize]);
        b = 0;
        for j in 0..input.len() as i64 {
            let c = input[j as usize].clone();
            if i == 1 && j == 0 && c == "-" {
                mode = 1;
            } else {
                let mut n: i64 = 0;
                while n < 10 && digits[n as usize] != c {
                    n += 1;
                }
                if n == 10 {
                    return String::from("invalid");
                }
                b = b * 10 + n;
            }
        }
        if b == 0 {
            return String::from("invalid");
        }
        if i == 0 {
            a = b;
        }
    }
    if b < a {
        return String::from("invalid");
    }
    return lucky(a,b,mode,even);
}
fn main() {
    let words = std::env::args().skip(1).collect::<Vec<String>>();
    println!("{}", selection(words));
}`,
});
