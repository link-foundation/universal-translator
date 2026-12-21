// Pass one Unicode scalar per cell. An empty cell represents NUL,
// which cannot be embedded directly in zero-terminated strings.
// Double every backslash. Follow the record grammar up to the
// longest valid prefix, including empty and trailing fields.
const rows = [
  'a,"b"',
  '"a","b""c"',
  '',
  ',a',
  'a,"',
  ' a , "b"',
  '"12",34',
  'a\tb, That is a TAB character',
  'a\\tb',
  'a\\n\\rb',
  'a\0b, That is a NUL character',
  "a\rb, Be sure to change RETURN to the '\\r' control character (#xd) ",
  'a\\b',
  '"a,b",🍎,',
  ' "missing',
  '"ok"oops,ignored',
  'word"tail,more',
  '"x\ny",z',
  'a,,',
  '"\0"',
];
function reference(text) {
  const fields = [];
  const escapes = {
    '\\': '\\\\',
    '\0': '\\0',
    '\r': '\\r',
    '\n': '\\n',
    '\t': '\\t',
  };
  let rest = text;
  while (true) {
    const [whole, quoted, plain] = /^(?: *"((?:""|[^"])*)" *|([^,"]*))/.exec(
      rest
    );
    fields.push(
      (quoted ?? plain)
        .replaceAll('""', '"')
        .replace(/[\\\0\r\n\t]/g, (c) => escapes[c])
    );
    if (rest[whole.length] !== ',') {
      break;
    }
    rest = rest.slice(whole.length + 1);
  }
  return fields.join('\t');
}
const inputs = rows.map((text) => [
  [...text].map((c) => (c === '\0' ? '' : c)),
  '"',
  '\\',
  '\t',
  '\n',
  '\r',
]);
const records = {
  pageid: 18312,
  revision: 420647,
  textLists: true,
  inputs,
  expected: rows.map(reference),
  name: `csv2tsv`,
  javascript: `function csv2tsv(cells, quote, slash, tab, lf, cr) {
  const n = cells.length;
  let i = 0;
  let active = 1;
  let out = "";
  while (active === 1) {
    let begin = i;
    while (i < n && cells[i] === " ") {
      i += 1;
    }
    let end = i;
    if (i < n && cells[i] === quote) {
      i += 1;
      let found = 0;
      while (i < n && found === 0) {
        if (cells[i] === quote) {
          if (i + 1 < n && cells[i + 1] === quote) {
            i += 2;
          } else {
            found = 1;
          }
        } else {
          i += 1;
        }
      }
      if (found === 1) {
        begin = end + 1;
        end = i;
        i += 1;
        while (i < n && cells[i] === " ") {
          i += 1;
        }
      }
    } else {
      while (i < n && cells[i] !== quote && cells[i] !== ",") {
        i += 1;
      }
      end = i;
    }
    let j = begin;
    while (j < end) {
      if (cells[j] === quote) {
        j += 1;
      }
      let letter = "";
      if (cells[j] === "") {
        letter = "0";
      }
      if (cells[j] === tab) {
        letter = "t";
      }
      if (cells[j] === lf) {
        letter = "n";
      }
      if (cells[j] === cr) {
        letter = "r";
      }
      if (letter !== "") {
        out += slash;
        out += letter;
      } else {
        if (cells[j] === slash) {
          out += slash;
        }
        out += cells[j];
      }
      j += 1;
    }
    if (i < n && cells[i] === ",") {
      out += tab;
      i += 1;
    } else {
      active = 0;
    }
  }
  return out;
}`,
  python: `def csv2tsv(cells, quote, slash, tab, lf, cr):
    n = len(cells)
    i = 0
    active = 1
    out = ""
    while active == 1:
        begin = i
        while i < n and cells[i] == " ":
            i += 1
        end = i
        if i < n and cells[i] == quote:
            i += 1
            found = 0
            while i < n and found == 0:
                if cells[i] == quote:
                    if i + 1 < n and cells[i + 1] == quote:
                        i += 2
                    else:
                        found = 1
                else:
                    i += 1
            if found == 1:
                begin = end + 1
                end = i
                i += 1
                while i < n and cells[i] == " ":
                    i += 1
        else:
            while i < n and cells[i] != quote and cells[i] != ",":
                i += 1
            end = i
        j = begin
        while j < end:
            if cells[j] == quote:
                j += 1
            letter = ""
            if cells[j] == "":
                letter = "0"
            if cells[j] == tab:
                letter = "t"
            if cells[j] == lf:
                letter = "n"
            if cells[j] == cr:
                letter = "r"
            if letter != "":
                out += slash
                out += letter
            else:
                if cells[j] == slash:
                    out += slash
                out += cells[j]
            j += 1
        if i < n and cells[i] == ",":
            out += tab
            i += 1
        else:
            active = 0
    return out`,
  go: `func csv2tsv(cells []string, quote string, slash string, tab string, lf string, cr string) string {
  n := len(cells)
  i := 0
  active := 1
  out := ""
  for active == 1 {
    begin := i
    for i < n && cells[i] == " " {
      i += 1
    }
    end := i
    if i < n && cells[i] == quote {
      i += 1
      found := 0
      for i < n && found == 0 {
        if cells[i] == quote {
          if i + 1 < n && cells[i + 1] == quote {
            i += 2
          } else {
            found = 1
          }
        } else {
          i += 1
        }
      }
      if found == 1 {
        begin = end + 1
        end = i
        i += 1
        for i < n && cells[i] == " " {
          i += 1
        }
      }
    } else {
      for i < n && cells[i] != quote && cells[i] != "," {
        i += 1
      }
      end = i
    }
    j := begin
    for j < end {
      if cells[j] == quote {
        j += 1
      }
      letter := ""
      if cells[j] == "" {
        letter = "0"
      }
      if cells[j] == tab {
        letter = "t"
      }
      if cells[j] == lf {
        letter = "n"
      }
      if cells[j] == cr {
        letter = "r"
      }
      if letter != "" {
        out += slash
        out += letter
      } else {
        if cells[j] == slash {
          out += slash
        }
        out += cells[j]
      }
      j += 1
    }
    if i < n && cells[i] == "," {
      out += tab
      i += 1
    } else {
      active = 0
    }
  }
  return out
}`,
  rust: `fn csv2tsv(cells: Vec<String>, quote: &str, slash: &str, tab: &str, lf: &str, cr: &str) -> String {
  let n = cells.len() as i64;
  let mut i = 0;
  let mut active = 1;
  let mut out = String::new();
  while active == 1 {
    let mut begin = i;
    while i < n && cells[(i) as usize] == " " {
      i += 1;
    }
    let mut end = i;
    if i < n && cells[(i) as usize] == quote {
      i += 1;
      let mut found = 0;
      while i < n && found == 0 {
        if cells[(i) as usize] == quote {
          if i + 1 < n && cells[(i + 1) as usize] == quote {
            i += 2;
          } else {
            found = 1;
          }
        } else {
          i += 1;
        }
      }
      if found == 1 {
        begin = end + 1;
        end = i;
        i += 1;
        while i < n && cells[(i) as usize] == " " {
          i += 1;
        }
      }
    } else {
      while i < n && cells[(i) as usize] != quote && cells[(i) as usize] != "," {
        i += 1;
      }
      end = i;
    }
    let mut j = begin;
    while j < end {
      if cells[(j) as usize] == quote {
        j += 1;
      }
      let mut letter = "";
      if cells[(j) as usize] == "" {
        letter = "0";
      }
      if cells[(j) as usize] == tab {
        letter = "t";
      }
      if cells[(j) as usize] == lf {
        letter = "n";
      }
      if cells[(j) as usize] == cr {
        letter = "r";
      }
      if letter != "" {
        out.push_str(slash);
        out.push_str(letter);
      } else {
        if cells[(j) as usize] == slash {
          out.push_str(slash);
        }
        out.push_str(&cells[j as usize]);
      }
      j += 1;
    }
    if i < n && cells[(i) as usize] == "," {
      out.push_str(tab);
      i += 1;
    } else {
      active = 0;
    }
  }
  return out;
}`,
};
export const csvRecords = [records];
