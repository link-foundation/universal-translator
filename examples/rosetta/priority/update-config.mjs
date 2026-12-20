import { withText } from './strings.mjs';

// Defaults follow the user entries, so first occurrence wins for both
// unknown and managed options. Keep hash comments verbatim.
const programs = withText({
  javascript: `const lines = readFileLines("config.txt");
let output = "";
let keys = "\\n";
for (let i = 0; i < lines.length + 4; i++) {
  let row = "NUMBEROFSTRAWBERRIES";
  if (i < lines.length) {
    row = lines[i];
  }
  if (i === lines.length) {
    row = "NEEDSPEELING";
  }
  if (i === lines.length + 1) {
    row = "SEEDSREMOVED";
  }
  if (i === lines.length + 2) {
    row = "NUMBEROFBANANAS";
  }
  const n = ut_scalar_length(row);
  let p = 0;
  while (p < n && (ut_scalar_at(row, p) === " " || ut_scalar_at(row, p) === "\\t")) {
    p++;
  }
  if (ut_scalar_at(row, p) === "#") {
    output += row + "\\n";
  } else {
    let prefix = "";
    let name = "";
    let value = "";
    let blanks = "";
    let state = 0;
    while (p < n) {
      let c = ut_scalar_at(row, p);
      if (c === " " || c === "\\t") {
        if (state === 1) {
          state = 2;
        }
        if (state === 2 && value !== "" && c === " ") {
          blanks += " ";
        }
      } else {
        if (ut_scalar_compare(c, " ") > 0 && ut_scalar_compare(c, "~") <= 0) {
          if (state === 0 && c === ";") {
            prefix = ";";
          } else {
            if (state === 2) {
              value += blanks;
              value += c;
              blanks = "";
            } else {
              state = 1;
              for (let k = 0; k < 26; k++) {
                if (ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k) === c) {
                  c = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", k);
                }
              }
              name += c;
            }
          }
        }
      }
      p++;
    }
    const token = "\\n" + name + "\\n";
    const width = ut_scalar_length(token);
    const size = ut_scalar_length(keys);
    let known = 0;
    for (let j = 0; j + width <= size; j++) {
      if (ut_scalar_slice(keys, j, j + width) === token) {
        known = 1;
      }
    }
    if (known === 0 && name !== "") {
      keys += name + "\\n";
      if (name === "NEEDSPEELING") {
        prefix = ";";
      }
      if (name === "SEEDSREMOVED" || name === "NUMBEROFBANANAS" || name === "NUMBEROFSTRAWBERRIES") {
        prefix = "";
      }
      if (name === "NUMBEROFBANANAS") {
        value = "1024";
      }
      if (name === "NUMBEROFSTRAWBERRIES") {
        value = "62000";
      }
      output += prefix + name;
      if (value !== "") {
        output += " " + value;
      }
      output += "\\n";
    }
  }
}
writeFile("config.txt", output);
console.log("updated");`,
  python: `entries = read_file_lines("config.txt")
entries.append("needspeeling")
entries.append("seedsremoved")
entries.append("numberofbananas")
entries.append("numberofstrawberries")
result = ""
seen = "\\n"
for entry in entries:
    n = ut_scalar_length(entry)
    start = 0
    while start < n and (ut_scalar_at(entry, start) == " " or ut_scalar_at(entry, start) == "\\t"):
        start += 1
    if ut_scalar_at(entry, start) == "#":
        result += entry
        result += "\\n"
    else:
        disabled = 0
        while start < n and (ut_scalar_at(entry, start) == ";" or ut_scalar_at(entry, start) == " " or ut_scalar_at(entry, start) == "\\t"):
            if ut_scalar_at(entry, start) == ";":
                disabled = 1
            start += 1
        key = ""
        while start < n and ut_scalar_at(entry, start) != " " and ut_scalar_at(entry, start) != "\\t":
            ch = ut_scalar_at(entry, start)
            j = 0
            while j < 26 and ut_scalar_at("abcdefghijklmnopqrstuvwxyz", j) != ch:
                j += 1
            if j < 26:
                ch = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", j)
            if ut_scalar_compare(ch, " ") > 0 and ut_scalar_compare(ch, "~") <= 0:
                key += ch
            start += 1
        needle = "\\n" + key + "\\n"
        length = ut_scalar_length(needle)
        pos = ut_scalar_length(seen) - length
        while pos >= 0 and ut_scalar_slice(seen, pos, pos + length) != needle:
            pos -= 1
        if key != "" and pos < 0:
            seen += key
            seen += "\\n"
            data = ""
            for i in range(start, n):
                letter = ut_scalar_at(entry, i)
                if ut_scalar_compare(letter, "~") <= 0 and ut_scalar_compare(letter, " ") >= 0 and (data != "" or letter != " "):
                    data += letter
            stop = ut_scalar_length(data)
            while stop > 0 and ut_scalar_at(data, stop - 1) == " ":
                stop -= 1
            data = ut_scalar_slice(data, 0, stop)
            if key == "NEEDSPEELING":
                disabled = 1
            if key == "SEEDSREMOVED":
                disabled = 0
            if key == "NUMBEROFSTRAWBERRIES":
                disabled = 0
                data = "62000"
            if key == "NUMBEROFBANANAS":
                disabled = 0
                data = "1024"
            if disabled == 1:
                result += ";"
            result += key
            if data != "":
                result += " "
                result += data
            result += "\\n"
write_file("config.txt", result)
print("updated")`,
  go: `func main() {
    input := utReadFileLines("config.txt")
    defaults := []string{"NEEDSPEELING", "SEEDSREMOVED", "NUMBEROFBANANAS", "NUMBEROFSTRAWBERRIES"}
    output := ""
    history := ""
    for i := 0; i < len(input) + len(defaults); i++ {
        line := ""
        if i < len(input) {
            line = input[i]
        } else {
            line = defaults[i - len(input)]
        }
        n := ut_scalar_length(line)
        p := 0
        for p < n && (ut_scalar_at(line, p) == " " || ut_scalar_at(line, p) == "\\t") {
            p++
        }
        if ut_scalar_at(line, p) == "#" {
            output += line
            output += "\\n"
        } else {
            prefix := ""
            key := ""
            param := ""
            split := 0
            for j := p; j < n; j++ {
                letter := ut_scalar_at(line, j)
                if split == 0 && (letter == " " || letter == "\\t") && key != "" {
                    split = 1
                }
                if ut_scalar_compare(letter, " ") >= 0 && ut_scalar_compare(letter, "~") <= 0 {
                    if split == 1 {
                        if param != "" || letter != " " {
                            param += letter
                        }
                    } else {
                        if letter == ";" && key == "" {
                            prefix = ";"
                        } else {
                            if letter != " " {
                                for k := 0; k < 26; k++ {
                                    if letter == ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k) {
                                        letter = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", k)
                                    }
                                }
                                key += letter
                            }
                        }
                    }
                }
            }
            at := 0
            duplicate := 0
            size := ut_scalar_length(history)
            for k := 0; k < size; k++ {
                if ut_scalar_at(history, k) == "\\n" {
                    if ut_scalar_slice(history, at, k) == key {
                        duplicate = 1
                    }
                    at = k + 1
                }
            }
            if duplicate == 0 && key != "" {
                history += key
                history += "\\n"
                end := ut_scalar_length(param)
                for end > 0 && ut_scalar_at(param, end - 1) == " " {
                    end--
                }
                param = ut_scalar_slice(param, 0, end)
                if key == "NEEDSPEELING" {
                    prefix = ";"
                }
                if key == "SEEDSREMOVED" || key == "NUMBEROFSTRAWBERRIES" || key == "NUMBEROFBANANAS" {
                    prefix = ""
                }
                if key == "NUMBEROFSTRAWBERRIES" {
                    param = "62000"
                }
                if key == "NUMBEROFBANANAS" {
                    param = "1024"
                }
                output += prefix
                output += key
                if param != "" {
                    output += " "
                    output += param
                }
                output += "\\n"
            }
        }
    }
    utWriteFile("config.txt", output)
    fmt.Println("updated")
}`,
  rust: `fn main() {
    let source = read_file_lines("config.txt");
    let defaults = vec![String::from("NEEDSPEELING"), String::from("SEEDSREMOVED"), String::from("NUMBEROFBANANAS"), String::from("NUMBEROFSTRAWBERRIES")];
    let count = source.len() as i64;
    let mut keys = String::from("\\n");
    let mut text = String::new();
    for index in 0..count + 4 {
        let mut line = String::new();
        if index < count {
            line.push_str(&source[index as usize]);
        } else {
            line.push_str(&defaults[(index - count) as usize]);
        }
        let length = ut_scalar_length(&line);
        let mut left = 0;
        while left < length && (ut_scalar_at(&line, left) == " " || ut_scalar_at(&line, left) == "\\t") {
            left += 1;
        }
        if ut_scalar_at(&line, left) == "#" {
            text.push_str(&line);
            text.push_str("\\n");
        } else {
            let mut off = 0;
            while left < length && (ut_scalar_at(&line, left) == ";" || ut_scalar_at(&line, left) == " " || ut_scalar_at(&line, left) == "\\t") {
                if ut_scalar_at(&line, left) == ";" {
                    off = 1;
                }
                left += 1;
            }
            let mut option = String::new();
            while left < length && ut_scalar_at(&line, left) != " " && ut_scalar_at(&line, left) != "\\t" {
                let mut ch = ut_scalar_at(&line, left);
                for i in 0..26 {
                    if ch == ut_scalar_at("abcdefghijklmnopqrstuvwxyz", i) {
                        ch = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", i);
                    }
                }
                if ut_scalar_compare(&ch, " ") > 0 && ut_scalar_compare(&ch, "~") <= 0 {
                    option.push_str(&ch);
                }
                left += 1;
            }
            let needle = format!("\\n{}\\n", option);
            let width = ut_scalar_length(&needle);
            let n = ut_scalar_length(&keys);
            let mut j = 0;
            while j + width <= n && ut_scalar_slice(&keys, j, j + width) != needle {
                j += 1;
            }
            if option != "" && j + width > n {
                keys.push_str(&option);
                keys.push_str("\\n");
                let mut data = String::new();
                let mut end = 0;
                for k in left..length {
                    let symbol = ut_scalar_at(&line, k);
                    if ut_scalar_compare(&symbol, " ") >= 0 && ut_scalar_compare(&symbol, "~") <= 0 && (symbol != " " || data != "") {
                        data.push_str(&symbol);
                        if symbol != " " {
                            end = ut_scalar_length(&data);
                        }
                    }
                }
                data = ut_scalar_slice(&data, 0, end);
                if option == "NEEDSPEELING" {
                    off = 1;
                }
                if option == "SEEDSREMOVED" {
                    off = 0;
                }
                if option == "NUMBEROFBANANAS" {
                    data = String::from("1024");
                    off = 0;
                }
                if option == "NUMBEROFSTRAWBERRIES" {
                    data = String::from("62000");
                    off = 0;
                }
                if off == 1 {
                    text.push_str(";");
                }
                text.push_str(&option);
                if data != "" {
                    text.push_str(" ");
                    text.push_str(&data);
                }
                text.push_str("\\n");
            }
        }
    }
    write_file("config.txt", &text);
    println!("updated");
}`,
});

const required =
  ';NEEDSPEELING\nSEEDSREMOVED\nNUMBEROFBANANAS 1024\nNUMBEROFSTRAWBERRIES 62000\n';
export const updateConfig = {
  pageid: 7117,
  revision: 418212,
  source: `import { readFileLines, writeFile } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_lines, write_file\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::{read_file_lines, write_file};\n\n${programs.rust}\n`,
  },
  runs: [
    [
      '# Fruit\n\nFAVOURITEFRUIT banana\nNEEDSPEELING\n; SEEDSREMOVED\nNUMBEROFBANANAS 48\n',
      `# Fruit\nFAVOURITEFRUIT banana\n${required}`,
    ],
    ['', required],
    [required, required],
    [
      ' # Unchanged 🍏  \r\n;;; \t;\r\n ;;other\tMiXed  CaSe🍏 \r\nother ignored\r\n; ; NUMBEROFSTRAWBERRIES 1\r\n ; SeEdSremoved\r\nNEEDSPEELING\r\nneedsPEELING\r\n;numberofbananas 2',
      ' # Unchanged 🍏  \n;OTHER MiXed  CaSe\nNUMBEROFSTRAWBERRIES 62000\nSEEDSREMOVED\n;NEEDSPEELING\nNUMBEROFBANANAS 1024\n',
    ],
    [
      'a   b\tc\u0001d\nAB   two words  \na ignored\n;; ab duplicate\n;  ;\n#needspeeling\n',
      `A bcd\nAB two words\n#needspeeling\n${required}`,
    ],
  ].map(([contents, result]) => ({
    files: { 'config.txt': contents },
    written: { 'config.txt': result },
    stdout: 'updated\n',
  })),
};
