// Canonical positive decimal choices. Reading through a line boundary
// distinguishes an empty answer (retry) from a closed input stream (stop).
const prompt =
  '1 fee fie\n2 huff and puff\n3 mirror mirror\n4 tick tock\nChoose:\n';
const phrases = ['fee fie', 'huff and puff', 'mirror mirror', 'tick tock'];
const quoted = phrases.map((s) => JSON.stringify(s));
const items = quoted.join(', ');

export const menu = {
  pageid: 2190,
  revision: 419426,
  runs: [
    ['1\n', 1, 'fee fie'],
    ['0\r\n5\r\n2\r\n', 3, 'huff and puff'],
    ['3.0\n\n-1\n🍏\n3', 5, 'mirror mirror'],
    ['99999999999999999999999999\n2x\n4\n', 3, 'tick tock'],
    ['2\r', 1, ''],
    ['', 1, ''],
  ].map(([input, attempts, choice]) => ({
    input,
    stdout: `\n${prompt.repeat(attempts)}${choice}\n`,
  })),
  javascript: `function menu(prompt, items) {
  while (items.length > 0) {
    for (let i = 0; i < items.length; i++) {
      console.log(\`\${i + 1} \${items[i]}\`);
    }
    console.log(prompt);
    let response = "";
    let c = readCharacter();
    while (c !== "" && c !== "\\n") {
      response += c;
      c = readCharacter();
    }
    for (let i = 0; i < items.length; i++) {
      const key = \`\${i + 1}\`;
      if (response === key || (c === "\\n" && response === key + "\\r")) {
        return items[i];
      }
    }
    if (c === "") {
      return "";
    }
  }
  return "";
}

console.log(menu("Empty:", []));
console.log(menu("Choose:", [${items}]));`,
  python: `def menu(label, options):
    if len(options) == 0:
        return ""
    more = 1
    while more == 1:
        for index in range(0, len(options)):
            print(f"{index + 1} {options[index]}")
        print(label)
        answer = ""
        letter = read_character()
        while letter != "\\n" and letter != "":
            answer += letter
            letter = read_character()
        pos = len(options)
        while pos > 0:
            number = f"{pos}"
            if answer == number or (letter == "\\n" and answer == number + "\\r"):
                return options[pos - 1]
            pos -= 1
        if letter == "":
            more = 0
    return ""

print(menu("Empty:", []))
print(menu("Choose:", [${items}]))`,
  go: `func menu(question string, choices []string) string {
    size := len(choices)
    for size > 0 {
        for n := 1; n <= size; n++ {
            fmt.Println(fmt.Sprintf("%v %v", n, choices[n - 1]))
        }
        fmt.Println(question)
        input := ""
        ch := utReadCharacter()
        for ch != "" && ch != "\\n" {
            input += ch
            ch = utReadCharacter()
        }
        for k := 1; k <= size; k++ {
            entry := fmt.Sprintf("%v", k)
            if input == entry || (ch == "\\n" && input == entry + "\\r") {
                return choices[k - 1]
            }
        }
        if ch == "" {
            return ""
        }
    }
    return ""
}

func main() {
    fmt.Println(menu("Empty:", []string{}))
    fmt.Println(menu("Choose:", []string{${items}}))
}`,
  rust: `fn menu(label: &str, entries: Vec<String>) -> String {
    let count = entries.len() as i64;
    let mut again = count;
    while again > 0 {
        let mut i: i64 = 0;
        while i < count {
            println!("{}", format!("{} {}", i + 1, entries[i as usize]));
            i += 1;
        }
        println!("{}", label);
        let mut text = String::new();
        let mut current = read_character();
        while current != "\\n" && current != "" {
            text += &current;
            current = read_character();
        }
        if current == "" {
            again = 0;
        }
        for j in 0..count {
            let key = format!("{}", j + 1);
            if text == key || (current == "\\n" && text == key + "\\r") {
                return entries[j as usize].clone();
            }
        }
    }
    return String::from("");
}

fn main() {
    println!("{}", menu("Empty:", vec![]));
    println!("{}", menu("Choose:", vec![${quoted.map((s) => `String::from(${s})`).join(', ')}]));
}`,
};
