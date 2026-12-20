import { withText } from './strings.mjs';

// A replacement is always literal. Only the original story supplies fields.
const cases = [
  [
    '<name> went for a walk in the park. <he or she>\nfound a <noun>. <name> decided to take it home.',
    ['Jo', 'She', 'telescope'],
  ],
  ['<🐝><place>, <🐝>!\n<place>!', ['Buzz', 'São Paulo']],
  ['<a> <b> <a> <c> <a>', ['<b>', 'one two', '']],
  ['No fields here.\nOne more line.', []],
  ['An unmatched <bracket\nand an empty <>.', []],
  ['', []],
];

function transcript([story, replies]) {
  const values = new Map();
  const result = story.replace(/<([^<>\r\n]+)>/gu, (_, name) => {
    if (!values.has(name)) {
      values.set(name, replies[values.size]);
    }
    return values.get(name);
  });
  if (values.size !== replies.length) {
    throw new Error('Expected one reply per distinct field');
  }
  const lines = story === '' ? [] : story.split('\n');
  return {
    input: [...lines, '', ...replies, ''].join('\n'),
    stdout: [...values.keys(), result, ''].join('\n'),
  };
}

export const madLibs = withText({
  pageid: 8047,
  revision: 420542,
  runs: cases.map(transcript),
  javascript: `let story = "";
let line = readLine();
while (line !== "") {
  if (story !== "") story += "\\n";
  story += line;
  line = readLine();
}
const prompts = [""];
const answers = [""];
let result = "";
const width = ut_scalar_length(story);
let i = 0;
while (i < width) {
  const ch = ut_scalar_at(story,i);
  let stop = i + 1;
  if (ch === "<") {
    while (stop < width && ut_scalar_at(story,stop) !== ">" && ut_scalar_at(story,stop) !== "<" && ut_scalar_at(story,stop) !== "\\n") stop++;
  }
  if (ch === "<" && stop > i + 1 && stop < width && ut_scalar_at(story,stop) === ">") {
    const key = ut_scalar_slice(story,i+1,stop);
    let at = 1;
    while (at < prompts.length && prompts[at] !== key) at++;
    if (at === prompts.length) {
      console.log(key);
      prompts.push(key);
      answers.push(readLine());
    }
    result += answers[at];
    i = stop + 1;
  } else {
    result += ch;
    i++;
  }
}
console.log(result);`,
  python: `text = ""
row = read_line()
while row != "":
    if text != "":
        text += "\\n"
    text += row
    row = read_line()
names = [""]
words = [""]
out = ""
left = 0
opening = -1
for pos in range(ut_scalar_length(text)):
    symbol = ut_scalar_at(text,pos)
    if symbol == "<":
        opening = pos
    if symbol == "\\n":
        opening = -1
    if symbol == ">" and opening >= 0:
        if pos > opening + 1:
            out += ut_scalar_slice(text,left,opening)
            name = ut_scalar_slice(text,opening+1,pos)
            index = len(names) - 1
            while index > 0 and names[index] != name:
                index -= 1
            if index == 0:
                print(name)
                index = len(names)
                names.append(name)
                words.append(read_line())
            out += words[index]
            left = pos + 1
        opening = -1
out += ut_scalar_slice(text,left,ut_scalar_length(text))
print(out)`,
  go: `func main() {
    input := ""
    line := utReadLine()
    for line != "" {
        if input != "" {
            input += "\\n"
        }
        input += line
        line = utReadLine()
    }
    labels := []string{""}
    data := []string{""}
    answer := ""
    field := ""
    size := ut_scalar_length(input)
    for k := 0; k < size; k++ {
        token := ut_scalar_at(input,k)
        if token == "<" {
            answer += field
            field = "<"
        } else if token == ">" && field != "" && field != "<" {
            label := ut_scalar_slice(field,1,ut_scalar_length(field))
            idx := 1
            for idx < len(labels) && labels[idx] != label {
                idx++
            }
            if idx == len(labels) {
                fmt.Println(label)
                labels = append(labels,label)
                data = append(data,utReadLine())
            }
            answer += data[idx]
            field = ""
        } else if token == "\\n" || token == ">" {
            answer += field
            answer += token
            field = ""
        } else if field == "" {
            answer += token
        } else {
            field += token
        }
    }
    answer += field
    fmt.Println(answer)
}`,
  rust: `fn main() {
    let mut source = String::new();
    let mut line = read_line();
    while line != "" {
        if source != "" {
            source += "\\n";
        }
        source += &line;
        line = read_line();
    }
    let mut fields = vec![String::from("")];
    let mut values = vec![String::from("")];
    let mut output = String::new();
    let mut start = 0;
    let mut left = -1;
    let end = ut_scalar_length(&source);
    for i in 0..end {
        let c = ut_scalar_at(&source,i);
        if c == "<" {
            left = i;
        } else if c == "\\n" {
            left = -1;
        } else if c == ">" {
            if left >= 0 && i > left + 1 {
                output += &ut_scalar_slice(&source,start,left);
                let key = ut_scalar_slice(&source,left+1,i);
                let mut pos = 1;
                while pos < fields.len() as i64 && fields[pos as usize] != key {
                    pos += 1;
                }
                if pos == fields.len() as i64 {
                    println!("{}",key);
                    fields.push(key);
                    values.push(read_line());
                }
                output += &values[pos as usize];
                start = i + 1;
            }
            left = -1;
        }
    }
    output += &ut_scalar_slice(&source,start,end);
    println!("{}",output);
}`,
});
