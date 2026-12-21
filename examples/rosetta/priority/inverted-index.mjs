import { withText } from './strings.mjs';

// Each entry points at a chain of document IDs. Documents arrive in
// order so testing just the last posting eliminates duplicate words.
const programs = withText({
  javascript: `const paths = process.argv.slice(2);
const terms = [""];
const heads = [0];
const documents = [-1];
const links = [0];
let i = 0;
while (true) {
  let text = "";
  if (i < paths.length) {
    text = readFile(paths[i]);
  } else {
    console.log("Search?");
    text = readLine();
    if (text === "") {
      break;
    }
  }
  const hits = new Array(paths.length).fill(0);
  let required = 0;
  let word = "";
  text += " ";
  const length = ut_scalar_length(text);
  for (let pos = 0; pos < length; pos++) {
    const c = ut_scalar_at(text, pos);
    if (c === " " || c === "\\n" || c === "\\t" || c === "\\r") {
      if (word !== "") {
        let k = 1;
        while (k < terms.length && terms[k] !== word) {
          k++;
        }
        if (i < paths.length) {
          if (k === terms.length) {
            terms.push(word);
            heads.push(0);
          }
          if (documents[heads[k]] !== i) {
            links.push(heads[k]);
            heads[k] = documents.length;
            documents.push(i);
          }
        } else {
          required++;
          if (k < terms.length) {
            let p = heads[k];
            while (p > 0) {
              const found = documents[p];
              hits[found] += 1;
              p = links[p];
            }
          }
        }
        word = "";
      }
    } else {
      word += c;
    }
  }
  if (i < paths.length) {
    i++;
  } else {
    for (let d = 0; d < paths.length; d++) {
      if (required > 0 && hits[d] === required) {
        console.log(paths[d]);
      }
    }
  }
}`,
  python: `files = sys.argv[1:]
words = [""]
first = [-1]
posting = [-1]
previous = [-1]
index = 0
while True:
    line = ""
    if index == len(files):
        print("Search?")
        line = read_line()
        if line == "":
            break
    else:
        line = read_file(files[index])
    matches = [0] * len(files)
    count = 0
    start = 0
    size = ut_scalar_length(line)
    for end in range(size + 1):
        symbol = ut_scalar_at(line, end)
        if end == size or symbol == " " or symbol == "\\t" or symbol == "\\r" or symbol == "\\n":
            if end > start:
                term = ut_scalar_slice(line, start, end)
                slot = len(words) - 1
                while slot > 0 and words[slot] != term:
                    slot -= 1
                if index == len(files):
                    count += 1
                    node = first[slot]
                    while node > 0:
                        doc = posting[node]
                        matches[doc] += 1
                        node = previous[node]
                else:
                    if slot == 0:
                        slot = len(words)
                        words.append(term)
                        first.append(0)
                    head = first[slot]
                    if posting[head] != index:
                        previous.append(head)
                        first[slot] = len(posting)
                        posting.append(index)
            start = end + 1
    if index < len(files):
        index += 1
    else:
        if count > 0:
            for n in range(len(files)):
                if matches[n] == count:
                    print(files[n])`,
  go: `func main() {
    paths := os.Args[1:]
    keys := []string{""}
    heads := []int{0}
    next := []int{0}
    docs := []int{-1}
    d := 0
    for {
        content := ""
        if d < len(paths) {
            content = utReadFile(paths[d])
        } else {
            fmt.Println("Search?")
            content = utReadLine()
            if content == "" {
                break
            }
        }
        totals := make([]int, len(paths))
        wanted := 0
        token := ""
        content += " "
        for _, ch := range ut_scalar_characters(content) {
            if ch != " " && ch != "\\t" && ch != "\\r" && ch != "\\n" {
                token += ch
            } else {
                if token != "" {
                    slot := 0
                    for i := 1; i < len(keys); i++ {
                        if keys[i] == token {
                            slot = i
                            break
                        }
                    }
                    if d == len(paths) {
                        wanted++
                        p := heads[slot]
                        for p != 0 {
                            file := docs[p]
                            totals[file]++
                            p = next[p]
                        }
                    } else {
                        if slot == 0 {
                            slot = len(keys)
                            keys = append(keys, token)
                            heads = append(heads, 0)
                        }
                        old := heads[slot]
                        if docs[old] != d {
                            heads[slot] = len(docs)
                            next = append(next, old)
                            docs = append(docs, d)
                        }
                    }
                    token = ""
                }
            }
        }
        if d == len(paths) {
            for j := 0; j < len(paths); j++ {
                if totals[j] == wanted && wanted != 0 {
                    fmt.Println(paths[j])
                }
            }
        } else {
            d++
        }
    }
}`,
  rust: `fn main() {
    let files = std::env::args().skip(1).collect::<Vec<String>>();
    let n = files.len() as i64;
    let mut keys = vec![String::from("")];
    let mut heads = vec![0];
    let mut prior = vec![0];
    let mut ids = vec![-1];
    let mut id: i64 = 0;
    loop {
        let mut line = String::new();
        if id == n {
            println!("Search?");
            line = read_line();
            if line == "" {
                break;
            }
        } else {
            line = read_file(&files[id as usize]);
        }
        let mut hits = vec![0; n as usize];
        let mut total: i64 = 0;
        let mut term = String::new();
        line.push_str(" ");
        for c in ut_scalar_characters(&line) {
            if c == " " || c == "\\t" || c == "\\n" || c == "\\r" {
                if term != "" {
                    let mut k: i64 = 1;
                    while k < keys.len() as i64 && keys[k as usize] != term {
                        k += 1;
                    }
                    if id < n {
                        if k == keys.len() as i64 {
                            keys.push(term.clone());
                            heads.push(0);
                        }
                        let last = heads[k as usize];
                        if ids[last as usize] != id {
                            heads[k as usize] = ids.len() as i64;
                            prior.push(last);
                            ids.push(id);
                        }
                    } else {
                        total += 1;
                        if k < keys.len() as i64 {
                            let mut cursor = heads[k as usize];
                            while cursor != 0 {
                                let key = ids[cursor as usize];
                                hits[key as usize] += 1;
                                cursor = prior[cursor as usize];
                            }
                        }
                    }
                    term = String::new();
                }
            } else {
                term.push_str(&c);
            }
        }
        if id < n {
            id += 1;
        } else {
            for j in 0..n {
                if total != 0 && hits[j as usize] == total {
                    println!("{}", files[j as usize]);
                }
            }
        }
    }
}`,
});

function session(files, queries) {
  const args = Object.keys(files);
  const output = ['Search?'];
  for (const query of queries) {
    if (!query) {
      break;
    }
    const terms = query.split(/\s+/u).filter(Boolean);
    for (const path of args) {
      const words = files[path].split(/\s+/u);
      if (terms.length && terms.every((term) => words.includes(term))) {
        output.push(path);
      }
    }
    output.push('Search?');
  }
  return {
    files,
    args,
    input: queries.join('\n'),
    stdout: `${output.join('\n')}\n`,
  };
}

export const invertedIndex = {
  pageid: 4709,
  revision: 414271,
  source: `import { readFile, readLine } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `import sys\nfrom common_library import read_file, read_line\n\n${programs.python}\n`,
    go: `package main\n\nimport (\n    "fmt"\n    "os"\n)\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::{read_file, read_line};\n\n${programs.rust}\n`,
  },
  runs: [
    session(
      {
        'first text': 'bird  bird\tred\r\nbird',
        'nest/two': 'red   blue\nbird',
        three: 'blue red',
        empty: '',
      },
      [
        'red',
        'bird',
        'bird red',
        'blue\tbird',
        'red red blue',
        'red missing',
        '   ',
        'Bird',
        'bir',
      ]
    ),
    session({ a: 'α café 🍏', b: '🍏', c: 'α café' }, [
      '🍏',
      '  café   α ',
      'α 🍏',
      '',
      'café',
    ]),
    session({ empty: '' }, ['missing']),
  ],
};
