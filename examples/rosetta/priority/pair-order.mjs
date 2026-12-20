// Compare the incoming item with the midpoint of the ordered prefix.
// Insert after ties so even an entirely tied input keeps its original order.
const colours = 'violet red green indigo blue yellow orange'.split(' ');
const rainbow = 'red orange yellow green blue indigo violet'.split(' ');
const quotes = colours.map((x) => JSON.stringify(x));
const items = quotes.join(', ');
const rustItems = quotes.map((x) => `String::from(${x})`).join(', ');

function transcript(rank, retry = false) {
  const input = [];
  const output = [];
  const compare = (a, b) => rank(a) - rank(b);
  for (let i = 1; i < colours.length; i++) {
    const next = colours[i];
    let candidates = colours.slice(0, i).sort(compare);
    while (candidates.length > 0) {
      const middle = Math.floor(candidates.length / 2);
      const item = candidates[middle];
      const prompt = `${next} ? ${item}`;
      if (retry && !input.length) {
        input.push('?');
        output.push(prompt, 'Use < = >');
      }
      const result = compare(next, item);
      input.push(result < 0 ? '<' : result > 0 ? '>' : '=');
      output.push(prompt);
      candidates =
        result < 0 ? candidates.slice(0, middle) : candidates.slice(middle + 1);
    }
  }
  output.push([...colours].sort(compare).join(' '));
  return { input: `${input.join('\n')}\n`, stdout: `${output.join('\n')}\n` };
}

export const pairOrder = {
  pageid: 13590,
  revision: 412948,
  runs: [
    transcript((name) => rainbow.indexOf(name)),
    transcript((name) => -rainbow.indexOf(name), true),
    transcript((name) => name.length),
    transcript(() => 0),
    { input: '', stdout: 'red ? violet\n\n' },
  ],
  javascript: `function arrange(items) {
  const order = new Array(items.length).fill(0);
  for (let i = 1; i < items.length; i++) {
    let low = 0;
    let high = i;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const other = order[mid];
      console.log(\`\${items[i]} ? \${items[other]}\`);
      const reply = readLine();
      if (reply === "") return "";
      if (reply === "<") {
        high = mid;
      } else if (reply === ">" || reply === "=") {
        low = mid + 1;
      } else {
        console.log("Use < = >");
      }
    }
    let j = i;
    while (j > low) {
      order[j] = order[j - 1];
      j--;
    }
    order[low] = i;
  }
  let answer = "";
  for (let k = 0; k < items.length; k++) {
    if (k > 0) answer += " ";
    answer += items[order[k]];
  }
  return answer;
}

console.log(arrange([${items}]));`,
  python: `def arrange(names):
    n = len(names)
    order = [0] * n
    for pos in range(n):
        start = 0
        count = pos
        while count > 0:
            half = count // 2
            at = start + half
            prev = order[at]
            print(f"{names[pos]} ? {names[prev]}")
            response = read_line()
            if response == "":
                return ""
            if response == "<":
                count = half
            else:
                if response == "=" or response == ">":
                    start = at + 1
                    count = count - half - 1
                else:
                    print("Use < = >")
        cursor = pos
        while cursor > start:
            order[cursor] = order[cursor - 1]
            cursor -= 1
        order[start] = pos
    line = ""
    for k in range(n):
        if k != 0:
            line += " "
        line += names[order[k]]
    return line

print(arrange([${items}]))`,
  go: `func arrange(labels []string) string {
    order := make([]int, len(labels))
    for k := 1; k < len(labels); k++ {
        left := 0
        right := k - 1
        for left <= right {
            mid := (left + right + 1) / 2
            idx := order[mid]
            fmt.Println(fmt.Sprintf("%v ? %v", labels[k], labels[idx]))
            relation := utReadLine()
            if relation == "" {
                return ""
            }
            if relation == "<" {
                right = mid - 1
            } else if relation == "=" || relation == ">" {
                left = mid + 1
            } else {
                fmt.Println("Use < = >")
            }
        }
        carry := k
        for j := left; j <= k; j++ {
            saved := order[j]
            order[j] = carry
            carry = saved
        }
    }
    result := ""
    for i := 0; i < len(labels); i++ {
        if i != 0 {
            result += " "
        }
        result += labels[order[i]]
    }
    return result
}

func main() {
    fmt.Println(arrange([]string{${items}}))
}`,
  rust: `fn arrange(entries: Vec<String>) -> String {
    let n = entries.len() as i64;
    let mut order = vec![0; n as usize];
    for i in 1..n {
        let mut from = 0;
        let mut until = i;
        while from < until {
            let at = from + (until - from) / 2;
            let index = order[at as usize];
            println!("{} ? {}", entries[i as usize], entries[index as usize]);
            let command = read_line();
            if command == "<" {
                until = at;
            } else if command == ">" || command == "=" {
                from = at + 1;
            } else if command == "" {
                return String::from("");
            } else {
                println!("Use < = >");
            }
        }
        let mut p = i;
        while p > from {
            order[p as usize] = order[(p - 1) as usize];
            p -= 1;
        }
        order[from as usize] = i;
    }
    let mut answer = String::new();
    for j in 0..n {
        if j > 0 {
            answer.push_str(" ");
        }
        let index = order[j as usize];
        answer += &entries[index as usize];
    }
    return answer;
}

fn main() {
    println!("{}", arrange(vec![${rustItems}]));
}`,
};
