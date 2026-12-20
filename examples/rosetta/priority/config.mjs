import { withText } from './strings.mjs';

// Only option names are folded. Commas introduce new members only in
// OTHERFAMILY. The other fields may contain commas and equals signs.
const programs = withText({
  javascript: `const lines = readFileLines("settings.txt");
let fullname = "";
let favouritefruit = "";
let needspeeling = "false";
let seedsremoved = "false";
let otherfamily = "";
for (let i = 0; i < lines.length; i++) {
  const text = lines[i];
  const n = ut_scalar_length(text);
  let p = 0;
  while (p < n && (ut_scalar_at(text, p) === " " || ut_scalar_at(text, p) === "\\t")) {
    p++;
  }
  let key = "";
  while (p < n && ut_scalar_at(text, p) !== "=" && ut_scalar_at(text, p) !== " " && ut_scalar_at(text, p) !== "\\t") {
    let c = ut_scalar_at(text, p);
    for (let k = 0; k < 26; k++) {
      if (c === ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k)) {
        c = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", k);
      }
    }
    key += c;
    p++;
  }
  while (p < n && (ut_scalar_at(text, p) === " " || ut_scalar_at(text, p) === "\\t")) {
    p++;
  }
  if (ut_scalar_at(text, p) === "=") {
    p++;
  }
  if (key === "NEEDSPEELING") {
    needspeeling = "true";
  }
  if (key === "SEEDSREMOVED") {
    seedsremoved = "true";
  }
  if (key === "OTHERFAMILY") {
    otherfamily = "";
  }
  while (p <= n) {
    while (p < n && (ut_scalar_at(text, p) === " " || ut_scalar_at(text, p) === "\\t")) {
      p++;
    }
    const start = p;
    let end = p;
    while (p < n && (key !== "OTHERFAMILY" || ut_scalar_at(text, p) !== ",")) {
      if (ut_scalar_at(text, p) !== " " && ut_scalar_at(text, p) !== "\\t") {
        end = p + 1;
      }
      p++;
    }
    const data = ut_scalar_slice(text, start, end);
    if (key === "FULLNAME") {
      fullname = data;
    }
    if (key === "FAVOURITEFRUIT") {
      favouritefruit = data;
    }
    if (key === "OTHERFAMILY" && data !== "") {
      otherfamily += "\\n" + data;
    }
    p++;
  }
}
console.log(fullname);
console.log(favouritefruit);
console.log(needspeeling);
console.log(seedsremoved + otherfamily);`,
  python: `fullname = ""
favouritefruit = ""
needspeeling = "false"
seedsremoved = "false"
otherfamily = ""
records = read_file_lines("settings.txt")
for record in records:
    end = ut_scalar_length(record)
    while end > 0 and (ut_scalar_at(record, end - 1) == " " or ut_scalar_at(record, end - 1) == "\\t"):
        end -= 1
    begin = 0
    while begin < end and (ut_scalar_at(record, begin) == "\\t" or ut_scalar_at(record, begin) == " "):
        begin += 1
    if begin < end and ut_scalar_at(record, begin) != "#" and ut_scalar_at(record, begin) != ";":
        label = ""
        while begin < end and ut_scalar_at(record, begin) != " " and ut_scalar_at(record, begin) != "=" and ut_scalar_at(record, begin) != "\\t":
            letter = ut_scalar_at(record, begin)
            pos = 0
            while pos < 26 and ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", pos) != letter:
                pos += 1
            if pos < 26:
                letter = ut_scalar_at("abcdefghijklmnopqrstuvwxyz", pos)
            label += letter
            begin += 1
        for part in range(2):
            while begin < end and (ut_scalar_at(record, begin) == " " or ut_scalar_at(record, begin) == "\\t"):
                begin += 1
            if part == 0 and ut_scalar_at(record, begin) == "=":
                begin += 1
        if label == "fullname":
            fullname = ut_scalar_slice(record, begin, end)
        if label == "favouritefruit":
            favouritefruit = ut_scalar_slice(record, begin, end)
        if label == "needspeeling":
            needspeeling = "true"
        if label == "seedsremoved":
            seedsremoved = "true"
        if label == "otherfamily":
            otherfamily = ""
            while end > begin:
                last = end
                while end > begin and ut_scalar_at(record, end - 1) != ",":
                    end -= 1
                left = end
                while left < last and (ut_scalar_at(record, left) == " " or ut_scalar_at(record, left) == "\\t"):
                    left += 1
                if left < last:
                    otherfamily = "\\n" + ut_scalar_slice(record, left, last) + otherfamily
                end -= 1
                while end > begin and (ut_scalar_at(record, end - 1) == "\\t" or ut_scalar_at(record, end - 1) == " "):
                    end -= 1
print(fullname)
print(favouritefruit)
print(needspeeling)
print(seedsremoved + otherfamily)`,
  go: `func main() {
    fullname := ""
    favouritefruit := ""
    needspeeling := "false"
    seedsremoved := "false"
    otherfamily := ""
    lines := utReadFileLines("settings.txt")
    for _, line := range lines {
        option := ""
        field := ""
        phase := 0
        blanks := ""
        length := ut_scalar_length(line)
        for i := 0; i <= length; i++ {
            ch := ut_scalar_at(line, i)
            if phase == 0 && ch != " " && ch != "\\t" {
                phase = 1
            }
            if phase == 1 && (ch == " " || ch == "\\t" || ch == "=") {
                if option == "otherfamily" {
                    otherfamily = ""
                }
                phase = 2
            }
            if i == length || (option == "otherfamily" && ch == ",") {
                if option == "fullname" {
                    fullname = field
                }
                if option == "favouritefruit" {
                    favouritefruit = field
                }
                if option == "otherfamily" && field != "" {
                    otherfamily += "\\n"
                    otherfamily += field
                }
                field = ""
                blanks = ""
            } else {
                if phase == 1 {
                    for j := 0; j < 26; j++ {
                        if ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", j) == ch {
                            ch = ut_scalar_at("abcdefghijklmnopqrstuvwxyz", j)
                        }
                    }
                    option += ch
                }
                if phase == 2 && ch != " " && ch != "\\t" {
                    phase = 3
                    if ch == "=" {
                        ch = ""
                    }
                }
                if phase == 3 {
                    if ch == " " || ch == "\\t" {
                        if field != "" {
                            blanks += ch
                        }
                    } else {
                        field += blanks
                        field += ch
                        blanks = ""
                    }
                }
            }
        }
        if option == "needspeeling" {
            needspeeling = "true"
        }
        if option == "seedsremoved" {
            seedsremoved = "true"
        }
    }
    fmt.Println(fullname)
    fmt.Println(favouritefruit)
    fmt.Println(needspeeling)
    fmt.Println(seedsremoved + otherfamily)
}`,
  rust: `fn main() {
    let lines = read_file_lines("settings.txt");
    let mut fullname = String::new();
    let mut favouritefruit = String::new();
    let mut needspeeling = String::from("false");
    let mut seedsremoved = String::from("false");
    let mut otherfamily = String::new();
    for line in &lines {
        let n = ut_scalar_length(line);
        let mut start = 0;
        while start < n && (ut_scalar_at(line, start) == " " || ut_scalar_at(line, start) == "\\t") {
            start += 1;
        }
        let mut option = String::new();
        while start < n && ut_scalar_at(line, start) != "=" && ut_scalar_at(line, start) != " " && ut_scalar_at(line, start) != "\\t" {
            let letter = ut_scalar_at(line, start);
            let mut j = 0;
            while j < 26 && ut_scalar_at("abcdefghijklmnopqrstuvwxyz", j) != letter {
                j += 1;
            }
            if j == 26 {
                option.push_str(&letter);
            } else {
                option.push_str(&ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", j));
            }
            start += 1;
        }
        if option == "NEEDSPEELING" {
            needspeeling = String::from("true");
        }
        if option == "SEEDSREMOVED" {
            seedsremoved = String::from("true");
        }
        if option == "OTHERFAMILY" {
            otherfamily = String::new();
        }
        while start < n && (ut_scalar_at(line, start) == " " || ut_scalar_at(line, start) == "\\t") {
            start += 1;
        }
        if start < n && ut_scalar_at(line, start) == "=" {
            start += 1;
        }
        for i in start..n + 1 {
            if i == n || (option == "OTHERFAMILY" && ut_scalar_at(line, i) == ",") {
                let mut end = i;
                while start < end && (ut_scalar_at(line, start) == " " || ut_scalar_at(line, start) == "\\t") {
                    start += 1;
                }
                while end > start && (ut_scalar_at(line, end - 1) == "\\t" || ut_scalar_at(line, end - 1) == " ") {
                    end -= 1;
                }
                if option == "FULLNAME" {
                    fullname = ut_scalar_slice(line, start, end);
                }
                if option == "FAVOURITEFRUIT" {
                    favouritefruit = ut_scalar_slice(line, start, end);
                }
                if option == "OTHERFAMILY" && start < end {
                    otherfamily.push_str("\\n");
                    otherfamily.push_str(&ut_scalar_slice(line, start, end));
                }
                start = i + 1;
            }
        }
    }
    println!("{}", fullname);
    println!("{}", favouritefruit);
    println!("{}", needspeeling);
    println!("{}{}", seedsremoved, otherfamily);
}`,
});

export const config = {
  pageid: 6683,
  revision: 416001,
  source: `import { readFileLines } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_lines\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::read_file_lines;\n\n${programs.rust}\n`,
  },
  runs: [
    [
      '# settings\n\nFULLNAME Foo Barber\nFAVOURITEFRUIT banana\nNEEDSPEELING\n; SEEDSREMOVED\nOTHERFAMILY Rhu Barber, Harry Barber\n',
      'Foo Barber\nbanana\ntrue\nfalse\nRhu Barber\nHarry Barber\n',
    ],
    [
      '\tFulLname =  Doe, Jane  \r\n; needspeeling\r\n\t# NEEDSPEELING\r\nfavouritefruit=GRape 🍏\r\nSEEDSremoved \r\nOtherFamily\t=\t李  文, Renée \t, Δ',
      'Doe, Jane\nGRape 🍏\nfalse\ntrue\n李  文\nRenée\nΔ\n',
    ],
    [
      'fullname\tA = B\notherfamily=One  Two\nneedspeeling\nseedsremoved',
      'A = B\n\ntrue\ntrue\nOne  Two\n',
    ],
    ['', '\n\nfalse\nfalse\n'],
  ].map(([contents, stdout]) => ({
    files: { 'settings.txt': contents },
    stdout,
  })),
};
