import { withText } from './strings.mjs';

const rows = [
  [
    ['April', "Tam O'Shanter", 'Emily'],
    [
      "Bubbly: I'm > Tam and <= Emily",
      'Burns: "When chapman billies leave the street ..."',
      'Short & shrift',
    ],
  ],
  [
    ['', 'A & "B" <C>', '羊😀'],
    ['', ']]> &amp; &lt;', "同じ ' <>"],
  ],
  [['A\tB\nC\rD'], ['A\r\nB\tC']],
  [[], []],
];
const entities = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&apos;'],
  ['\t', '&#9;'],
  ['\n', '&#10;'],
  ['\r', '&#13;'],
]);
const escape = (text) => [...text].map((c) => entities.get(c) ?? c).join('');
function document(names, notes) {
  const elements = names.map(
    (name, i) =>
      `<Character name="${escape(name)}">${escape(notes[i])}</Character>`
  );
  return `<CharacterRemarks>${elements.join('')}</CharacterRemarks>`;
}

export const xmlOutput = withText({
  pageid: 1606,
  revision: 416130,
  name: 'remarks',
  textLists: true,
  inputs: rows,
  expected: rows.map(([names, notes]) => document(names, notes)),
  javascript: String.raw`function escaped(text) {
  let out = "";
  const n = ut_scalar_length(text);
  for (let i = 0; i < n; i++) {
    const ch = ut_scalar_at(text, i);
    if (ch === "&") out += "&amp;";
    else if (ch === "<") out += "&lt;";
    else if (ch === ">") out += "&gt;";
    else if (ch === "\"") out += "&quot;";
    else if (ch === "'") out += "&apos;";
    else if (ch === "\t") out += "&#9;";
    else if (ch === "\n") out += "&#10;";
    else if (ch === "\r") out += "&#13;";
    else out += ch;
  }
  return out;
}

function remarks(names, notes) {
  let xml = "<CharacterRemarks>";
  for (let k = 0; k < names.length; k++) {
    xml += "<Character name=\"";
    xml += escaped(names[k]);
    xml += "\">";
    xml += escaped(notes[k]);
    xml += "</Character>";
  }
  return xml + "</CharacterRemarks>";
}`,
  python: String.raw`def remarks(names, notes):
    body = "<CharacterRemarks>"
    for i in range(len(names)):
        body += "<Character name=\""
        for field in range(2):
            text = names[i]
            if field == 1:
                body += "\">"
                text = notes[i]
            for j in range(ut_scalar_length(text)):
                char = ut_scalar_at(text, j)
                if char == "'":
                    body += "&apos;"
                elif char == "\"":
                    body += "&quot;"
                elif char == "&":
                    body += "&amp;"
                elif char == ">":
                    body += "&gt;"
                elif char == "<":
                    body += "&lt;"
                elif char == "\n":
                    body += "&#10;"
                elif char == "\r":
                    body += "&#13;"
                elif char == "\t":
                    body += "&#9;"
                else:
                    body += char
        body += "</Character>"
    body += "</CharacterRemarks>"
    return body`,
  go: String.raw`func encodeField(value string) string {
    out := ""
    n := ut_scalar_length(value)
    for pos := 0; pos < n; pos++ {
        ch := ut_scalar_at(value, pos)
        if ch == "<" {
            out += "&lt;"
        } else if ch == ">" {
            out += "&gt;"
        } else if ch == "&" {
            out += "&amp;"
        } else if ch == "'" {
            out += "&apos;"
        } else if ch == "\"" {
            out += "&quot;"
        } else if ch == "\t" {
            out += "&#9;"
        } else if ch == "\n" {
            out += "&#10;"
        } else if ch == "\r" {
            out += "&#13;"
        } else {
            out += ch
        }
    }
    return out
}

func remarks(names []string, notes []string) string {
    result := "<CharacterRemarks>"
    for i := 0; i < len(names); i++ {
        label := encodeField(names[i])
        comment := encodeField(notes[i])
        result += "<Character name=\"" + label + "\">" + comment + "</Character>"
    }
    return result + "</CharacterRemarks>"
}`,
  rust: String.raw`fn escaped(value: &str) -> String {
    let mut field = String::new();
    let count = ut_scalar_length(value);
    for j in 0..count {
        let c = ut_scalar_at(value, j);
        if c == "&" {
            field.push_str("&amp;");
        } else if c == "\"" {
            field.push_str("&quot;");
        } else if c == "'" {
            field.push_str("&apos;");
        } else if c == "<" {
            field.push_str("&lt;");
        } else if c == ">" {
            field.push_str("&gt;");
        } else if c == "\r" {
            field.push_str("&#13;");
        } else if c == "\n" {
            field.push_str("&#10;");
        } else if c == "\t" {
            field.push_str("&#9;");
        } else {
            field.push_str(&c);
        }
    }
    return field;
}

fn remarks(names: Vec<String>, notes: Vec<String>) -> String {
    let mut xml = String::from("<CharacterRemarks>");
    let count = notes.len() as i64;
    for i in 0..count {
        xml.push_str("<Character name=\"");
        xml.push_str(&escaped(&names[i as usize]));
        xml.push_str("\">");
        xml.push_str(&escaped(&notes[i as usize]));
        xml.push_str("</Character>");
    }
    xml.push_str("</CharacterRemarks>");
    return xml;
}`,
});
