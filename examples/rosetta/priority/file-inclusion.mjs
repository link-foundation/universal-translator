import { withText } from './strings.mjs';

// Replace a whole line (including its line ending) in a single pass.
// The two accepted forms are #include "name.inc" and include!("name.inc");
// for existing local files with a nonempty lowercase ASCII stem.
const files = {
  'one.inc': 'const n = 1;\n',
  'two.inc': 'α = "🍎"\r\n',
  'empty.inc': '',
  'nested.inc': '#include "one.inc"\n',
  'tail.inc': 'last',
};
function example(source) {
  let count = 0;
  const output = source.replace(
    /^(?:#include "([a-z]+\.inc)"|include!\("([a-z]+\.inc)"\);)(?:\r?\n|$)/gmu,
    (_, c, rust) => {
      count++;
      return files[c ?? rust];
    }
  );
  return {
    files: { 'source.txt': source, ...files },
    written: { 'expanded.txt': output },
    stdout: `${count}\n`,
  };
}
export const fileInclusion = {
  pageid: 13668,
  revision: 419744,
  calls: ['expand("source.txt")'],
  runs: [
    '',
    'no directives here\n\nend',
    'before\n#include "one.inc"\n#include "two.inc"\nafter\n',
    'include!("one.inc");\r\ninclude!("two.inc");',
    '#include "empty.inc"\n#include "tail.inc"\nmore\n',
    '#include "one.inc"\n#include "nested.inc"\ninclude!("one.inc");\n',
    ' #include "one.inc"\n#include "../one.inc"\ninclude!("two.inc")\n#include ".inc"\n#include "one.inc" // tail',
    '✓\r\n#include "one.inc"\r\n\r\n#include "tail.inc"',
  ].map(example),
  ...withText({
    javascript: String.raw`function expand(path) {
  const text = readFile(path);
  const size = ut_scalar_length(text);
  let count = 0;
  let out = "";
  let start = 0;
  while (start < size) {
    let end = start;
    while (end < size && ut_scalar_at(text, end) !== "\n") end++;
    let next = end;
    if (end < size) {
      next++;
      if (end > start && ut_scalar_at(text, end - 1) === "\r") end--;
    }
    let cut = 0;
    if (end - start >= 16) {
      const prefix = ut_scalar_slice(text, start, start + 10);
      if (prefix === "#include \"" && ut_scalar_at(text,end - 1) === "\"") cut = end - 1;
      if (prefix === "include!(\"" && ut_scalar_slice(text,end - 3,end) === "\");") cut = end - 3;
    }
    let valid = 0;
    if (cut > start + 14 && ut_scalar_slice(text, cut - 4, cut) === ".inc") {
      valid = 1;
      for (let i = start + 10; i < cut - 4; i++) {
        const c = ut_scalar_at(text,i);
        if (ut_scalar_compare(c,"a") < 0 || ut_scalar_compare(c,"z") > 0) valid = 0;
      }
    }
    if (valid === 1) {
      const file = ut_scalar_slice(text, start + 10, cut);
      const body = readFile(file);
      out += body;
      count++;
    } else {
      out += ut_scalar_slice(text,start,next);
    }
    start = next;
  }
  writeFile("expanded.txt", out);
  return count;
}`,
    python: String.raw`def expand(path):
    source = read_file(path)
    output = ""
    pos = 0
    count = 0
    size = ut_scalar_length(source)
    while pos < size:
        begin = pos
        while pos < size and ut_scalar_at(source, pos) != "\n":
            pos += 1
        limit = pos
        if pos < size:
            if limit > begin and ut_scalar_at(source, limit - 1) == "\r":
                limit -= 1
            pos += 1
        line = ut_scalar_slice(source, begin, limit)
        length = limit - begin
        stop = 0
        if length >= 16:
            tag = ut_scalar_slice(line, 0, 10)
            if tag == "#include \"" and ut_scalar_slice(line, length - 5, length) == ".inc\"":
                stop = length - 5
            if tag == "include!(\"" and ut_scalar_slice(line, length - 7, length) == ".inc\");":
                stop = length - 7
        end = 10
        while end < stop:
            ch = ut_scalar_at(line, end)
            if ut_scalar_compare(ch, "a") < 0 or ut_scalar_compare(ch, "z") > 0:
                stop = 0
            end += 1
        if stop > 10:
            name = ut_scalar_slice(line, 10, stop + 4)
            content = read_file(name)
            output += content
            count += 1
        else:
            output += ut_scalar_slice(source, begin, pos)
    write_file("expanded.txt", output)
    return count`,

    go: String.raw`func expand(path string) int {
    input := utReadFile(path)
    length := ut_scalar_length(input)
    result := ""
    copies := 0
    start := 0
    for start < length {
        finish := start
        for finish < length && ut_scalar_at(input,finish) != "\n" {
            finish++
        }
        next := finish
        if finish < length {
            next++
            if finish > start && ut_scalar_at(input,finish - 1) == "\r" {
                finish--
            }
        }
        i := start + 10
        for i < finish && ut_scalar_compare(ut_scalar_at(input,i),"a") >= 0 && ut_scalar_compare(ut_scalar_at(input,i),"z") <= 0 {
            i++
        }
        use := 0
        if i > start + 10 {
            prefix := ut_scalar_slice(input,start,start+10)
            suffix := ut_scalar_slice(input,i,finish)
            if prefix == "#include \"" && suffix == ".inc\"" {
                use = 1
            }
            if prefix == "include!(\"" && suffix == ".inc\");" {
                use = 1
            }
        }
        if use == 1 {
            file := ut_scalar_slice(input,start+10,i+4)
            included := utReadFile(file)
            result += included
            copies++
        } else {
            result += ut_scalar_slice(input,start,next)
        }
        start = next
    }
    utWriteFile("expanded.txt", result)
    return copies
}`,
    rust: String.raw`fn expand(path: &str) -> i64 {
    let source = read_file(path);
    let mut buffer = String::new();
    let mut copies = 0;
    let size = ut_scalar_length(&source);
    let mut start = 0;
    while start < size {
        let mut stop = start;
        while stop < size && ut_scalar_at(&source, stop) != "\n" {
            stop += 1;
        }
        let mut next = stop;
        if stop < size {
            next += 1;
            if stop > start && ut_scalar_at(&source, stop - 1) == "\r" {
                stop -= 1;
            }
        }
        let mut edge = 0;
        if stop - start >= 16 {
            let prefix = ut_scalar_slice(&source, start, start + 10);
            if prefix == "#include \"" && ut_scalar_slice(&source, stop - 5, stop) == ".inc\"" {
                edge = stop - 5;
            }
            if prefix == "include!(\"" && ut_scalar_slice(&source, stop - 7, stop) == ".inc\");" {
                edge = stop - 7;
            }
        }
        let mut i = edge;
        while i > start + 10 {
            i -= 1;
            let c = ut_scalar_at(&source, i);
            if ut_scalar_compare(&c, "a") < 0 || ut_scalar_compare(&c, "z") > 0 {
                edge = 0;
            }
        }
        if edge > start + 10 {
            let file = ut_scalar_slice(&source, start + 10, edge + 4);
            let inserted = read_file(&file);
            buffer.push_str(&inserted);
            copies += 1;
        } else {
            buffer.push_str(&ut_scalar_slice(&source, start, next));
        }
        start = next;
    }
    write_file("expanded.txt", &buffer);
    copies
}`,
  }),
};
