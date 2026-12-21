import { withText } from './strings.mjs';
// LF-delimited, XML-compatible plain text. A lone newline becomes
// a line break and one or more blank lines start a new paragraph.
const texts = [
  'Title & overview\n\n1. A < B\n2. A > C',
  '\n\nFirst\nnext\n\n\nlast\n',
  '<span>π</span> & "quotes"',
  'one\ntwo\nthree',
  '',
  '\n',
];
const opening =
  "<!DOCTYPE html><html xmlns='http://www.w3.org/1999/xhtml'><head><title>Text</title></head><body>";
const closing = '</body></html>';
const html = withText({
  pageid: 8314,
  revision: 420904,
  name: 'document',
  inputs: texts.map((t) => [t]),
  expected: texts.map(
    (t) =>
      opening +
      t
        .split(/\n{2,}/)
        .map((part) => part.replace(/^\n|\n$/g, ''))
        .filter(Boolean)
        .map(
          (paragraph) =>
            `<p>${paragraph
              .replaceAll('&', '&amp;')
              .replaceAll('<', '&lt;')
              .replaceAll('>', '&gt;')
              .replaceAll('\n', '<br />')}</p>`
        )
        .join('') +
      closing
  ),
  javascript: `function document(text) {
  let out = "${opening}";
  let active = 0;
  let gap = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const c = ut_scalar_at(text, i);
    if (c === "\\n") {
      gap++;
    } else {
      if (active === 0) {
        out += "<p>";
        active = 1;
      } else if (gap === 1) {
        out += "<br />";
      } else if (gap > 1) {
        out += "</p><p>";
      }
      gap = 0;
      if (c === "&") {
        out += "&amp;";
      } else if (c === "<") {
        out += "&lt;";
      } else if (c === ">") {
        out += "&gt;";
      } else {
        out += c;
      }
    }
  }
  if (active === 1) {
    out += "</p>";
  }
  out += "${closing}";
  return out;
}`,
  python: `def document(text):
    out = "${opening}"
    active = 0
    gap = 0
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text, i)
        if c == "\\n":
            gap += 1
        else:
            if active == 0:
                out += "<p>"
                active = 1
            elif gap == 1:
                out += "<br />"
            elif gap > 1:
                out += "</p><p>"
            gap = 0
            if c == "&":
                out += "&amp;"
            elif c == "<":
                out += "&lt;"
            elif c == ">":
                out += "&gt;"
            else:
                out += c
    if active == 1:
        out += "</p>"
    out += "${closing}"
    return out`,
  go: `func document(text string) string {
  out := "${opening}"
  active := 0
  gap := 0
  for i := 0; i < ut_scalar_length(text); i++ {
    c := ut_scalar_at(text, i)
    if c == "\\n" {
      gap++
    } else {
      if active == 0 {
        out += "<p>"
        active = 1
      } else if gap == 1 {
        out += "<br />"
      } else if gap > 1 {
        out += "</p><p>"
      }
      gap = 0
      if c == "&" {
        out += "&amp;"
      } else if c == "<" {
        out += "&lt;"
      } else if c == ">" {
        out += "&gt;"
      } else {
        out += c
      }
    }
  }
  if active == 1 {
    out += "</p>"
  }
  out += "${closing}"
  return out
}`,
  rust: `fn document(text: &str) -> String {
  let mut out = String::from("${opening}");
  let mut active = 0;
  let mut gap = 0;
  for i in 0..ut_scalar_length(text) {
    let c = ut_scalar_at(text, i);
    if c == "\\n" {
      gap += 1;
    } else {
      if active == 0 {
        out.push_str("<p>");
        active = 1;
      } else if gap == 1 {
        out.push_str("<br />");
      } else if gap > 1 {
        out.push_str("</p><p>");
      }
      gap = 0;
      if c == "&" {
        out.push_str("&amp;");
      } else if c == "<" {
        out.push_str("&lt;");
      } else if c == ">" {
        out.push_str("&gt;");
      } else {
        out.push_str(&c);
      }
    }
  }
  if active == 1 {
    out.push_str("</p>");
  }
  out.push_str("${closing}");
  return out;
}`,
});
export const plainMarkup = [html];
