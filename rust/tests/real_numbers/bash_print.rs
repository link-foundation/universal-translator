use super::{Translator, read_back, translate};

#[test]
fn prints_whole_bash_reals_with_their_type_intact() {
    let source = "console.log(3.75);\nconsole.log(-40.0);\nconsole.log(100.0);\nconsole.log(0.0);\nconsole.log(-0.0);\n";
    let written = translate(source, "javascript", "bash");
    assert!(written.contains("printf '%.0f\\n' -40.0"), "{written}");
    assert!(written.contains("printf '%.0f\\n' -0.0"), "{written}");
    read_back(source, "bash");
    let translator = Translator::new();
    for argument in [
        "",
        "- 3.0",
        "3.5",
        "1.0 2.0",
        "\"$x\"",
        "1.00000000000000001",
        "9007199254740992.0",
    ] {
        let input = format!("printf '%.0f' {argument}");
        assert!(translator.to_meta(&input, "bash").is_err(), "{input}");
    }
}

#[test]
fn keeps_text_returned_by_bash_real_formatters_literal() {
    let source = r#"function label(data) {
  const x = data[0];
  let text = "nonnegative";
  if (x < 0.0) {
    text = "-n";
  }
  return text;
}
const result = label([-1.5, 2.25]);
console.log(result);
console.log(label([2.25]));
"#;
    read_back(source, "bash");
    let written = translate(source, "javascript", "bash");
    assert!(written.contains(r#"printf '%s\n' "$result""#), "{written}");
    for extra in ["console.log(x);", "const ratio = x / x;"] {
        let invalid = source.replace("return text;", &format!("{extra} return text;"));
        let error = Translator::new()
            .translate(&invalid, "javascript", "bash", super::Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("real-number"), "{error}");
    }
}

#[test]
fn rechecks_bounded_real_scaling_loops_in_bash() {
    let source = "let rest = 125.0;
let exponent = 0;
while (rest >= 10.0) {
  rest = rest / 10.0;
  exponent++;
}
console.log(rest);
console.log(exponent);
";
    read_back(source, "bash");
    let written = translate(source, "javascript", "bash");
    assert!(written.contains("while {\n    ut_real_scalar"), "{written}");
    read_back(
        "let x = 8.0; while (x > 1.0) { x = x / 2.0; } console.log(x);",
        "bash",
    );
    for invalid in [
        source.replace("/ 10.0", "/ 1.0"),
        source.replace(">= 10.0", ">= 0.0"),
        source.replace("125.0", "100.0 + 25.0"),
        source.replace("exponent++;", "rest = 125.0;"),
    ] {
        let error = Translator::new()
            .translate(&invalid, "javascript", "bash", super::Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("real-number"), "{error}");
    }
}

#[test]
fn checks_the_next_real_product_before_scaling_up_in_bash() {
    let source = "const limit = 1000.0;
let place = 1.0;
while (limit >= place * 10.0) {
  place *= 10.0;
}
console.log(place);
";
    read_back(source, "bash");
    let both = source.replace(
        "console.log(place);",
        "while (place >= 10.0) { place = place / 10.0; } console.log(place);",
    );
    read_back(&both, "bash");
    read_back(&source.replace("limit >=", "1000.0 >"), "bash");
    for invalid in [
        source.replace("1.0;", "0.0;"),
        source.replace("10.0", "1.0"),
        source.replace("*= 10.0", "*= 2.0"),
        source.replace("1000.0", "500.0 + 500.0"),
        source.replace("1000.0", "1000000000000000.0"),
        source.replace("place *= 10.0;", "place *= 10.0; place = 1.0;"),
    ] {
        let error = Translator::new()
            .translate(&invalid, "javascript", "bash", super::Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("real-number"), "{error}");
    }
}

#[test]
fn extracts_digits_with_bounded_repeated_subtraction_in_bash() {
    let source = r#"let text = "";
let rest = 905.0;
let place = 10.0;
while (rest >= place * 10.0) {
  place *= 10.0;
}
while (place >= 1.0) {
  let digit = 0;
  while (rest >= place) {
    digit++;
    rest -= place;
  }
  text = `${text}${digit}`;
  if (place === 10.0) {
    text += ".";
  }
  place = place / 10.0;
}
console.log(text);
"#;
    read_back(source, "bash");
    let plain = source
        .replace("905.0", "35.5")
        .replace("while (rest >= place * 10.0) {\n  place *= 10.0;\n}\n", "")
        .replace("  if (place === 10.0) {\n    text += \".\";\n  }\n", "");
    read_back(&plain, "bash");
    for invalid in [
        source.replace("905.0", "1025.0"),
        plain.replace("35.5", "35.1"),
        source.replace("rest -= place;", "rest += place;"),
        source.replace("rest -= place;", "rest -= place; place = 0.0;"),
        source.replace("place >= 1.0", "place >= 0.0"),
        source.replace(r#"text += ".";"#, "rest = 905.0;"),
    ] {
        let error = Translator::new()
            .translate(&invalid, "javascript", "bash", super::Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("real-number"), "{error}");
    }
}

#[test]
fn packs_computed_bash_vector_elements_after_lifting_real_operations_in_order() {
    let source = r#"function storage(n) {
  return new Array(n).fill(0.0);
}
function ratio(x, scale) {
  return x / scale;
}
function signs(data) {
  let out = "";
  for (let i = 0; i < data.length; i++) {
    if (data[i] < 0.0) {
      out += "-";
    } else {
      out += "+";
    }
  }
  return out;
}
const values = storage(3);
values[1] = -2.5;
const scale = 0.5;
console.log(signs([ratio(values[1], scale), ratio(1.25, scale), values[1 + 0], 1e-8]));
console.log(signs([1e-8, -0.1]));
"#;
    read_back(source, "bash");
    let written = translate(source, "javascript", "bash");
    assert!(written.contains(r#"signs "$REPLY_1 $REPLY "#), "{written}");
    let malformed = written.replace("$REPLY_1 $REPLY", "$REPLY_1$REPLY");
    let translator = Translator::new();
    assert!(translator.to_meta(&malformed, "bash").is_err());
    let zero = source.replace("x / scale", "x / 0.0");
    let error = translator
        .translate(&zero, "javascript", "bash", super::Mode::default())
        .unwrap_err();
    assert!(error.to_string().contains("real-number"), "{error}");
}
