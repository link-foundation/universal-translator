//! Paired with js/tests/regex-literals.test.js.
use universal_translator::{Mode, translate};

const LITERAL: &str = "/^[A-Za-z0-9_-]+$/u";
const SIGIL: &str = r"~r/\A[A-Za-z0-9_-]+\z/u";

fn elixir(source: &str) -> String {
    translate(source, "typescript", "elixir", Mode::default()).unwrap()
}

fn reverse(output: &str) -> String {
    translate(output, "elixir", "typescript", Mode::default()).unwrap()
}

#[test]
fn round_trips_regex_with_strict_end_of_input() {
    let source = format!("const pattern = {LITERAL};");
    let identity = translate(&source, "typescript", "typescript", Mode::default()).unwrap();
    assert_eq!(identity.trim(), source);
    let output = elixir(&source);
    assert_eq!(output.trim(), format!("pattern = {SIGIL}"));
    assert!(reverse(&output).contains(LITERAL));
}

#[test]
fn translates_local_module_and_inline_regex_tests() {
    let declaration = format!("const pattern = {LITERAL};");
    let header = "function valid(value: string): boolean {";
    let body = "return pattern.test(value);\n}";
    for source in [
        format!("{header}\n{declaration}\n{body}"),
        format!("{declaration}\n{header}\n{body}"),
        format!("{header}\n{body}\n{declaration}"),
        format!("{header}\nreturn {LITERAL}.test(value);\n}}"),
    ] {
        let output = elixir(&source);
        assert!(output.contains(SIGIL), "{output}");
        assert!(output.contains("Regex.match?("), "{output}");
        assert!(reverse(&output).contains(".test(value)"));
    }
}

#[test]
fn follows_immutable_regex_aliases_without_accepting_other_members() {
    let source = format!(
        "function valid(value: string): boolean {{
  const pattern = {LITERAL};
  const first = pattern;
  const second = first;
  return second.test(value);
}}"
    );
    assert!(elixir(&source).contains("Regex.match?(second, value)"));
    for target in ["sql", "python", "elixir"] {
        let output = translate(&source, "typescript", target, Mode::default()).unwrap();
        let js = translate(&output, target, "javascript", Mode::default()).unwrap();
        assert!(js.contains("valid(value)"), "{js}");
        for (replacement, member) in [(".exec(", "second.exec"), ("(", "second")] {
            let bad = source.replace(".test(", replacement);
            let error = translate(&bad, "typescript", target, Mode::default())
                .unwrap_err()
                .to_string();
            assert!(
                error.contains(&format!("Unsupported regex call {member} on {LITERAL}"))
                    && error.contains("line 5"),
                "{error}"
            );
        }
    }
}

#[test]
fn agda_restores_the_name_of_a_standalone_regex() {
    let source = format!("const pattern = {LITERAL};");
    let agda = translate(&source, "typescript", "agda", Mode::default()).unwrap();
    assert!(agda.contains("f-patternValue : IO"));
    let readback = translate(&agda, "agda", "javascript", Mode::default()).unwrap();
    assert!(readback.contains("function pattern(subject)"), "{readback}");
}

#[test]
fn reports_unsupported_regex_and_source_line() {
    let error = translate(
        "const n = 1;\nconst pattern = /a/g;",
        "typescript",
        "elixir",
        Mode::default(),
    )
    .unwrap_err()
    .to_string();
    assert!(
        error.contains("Unsupported regex literal /a/g") && error.contains("line 2"),
        "{error}"
    );
}

#[test]
fn still_parses_chained_division() {
    assert!(elixir("const ratio = 18 / 3 / 2;").contains("18 / 3 / 2"));
}

#[test]
fn identifies_dangling_regex_calls_with_the_pattern_and_line() {
    for call in ["p.exec(value)", "p.test()", "/^a$/.exec(value)"] {
        let input = format!(
            "function valid(value: string): boolean {{\n  const p = /^a$/;\n  return {call};\n}}"
        );
        for target in ["python", "elixir", "sql"] {
            let error = translate(&input, "typescript", target, Mode::default())
                .unwrap_err()
                .to_string();
            assert!(
                error.contains("Unsupported regex call")
                    && error.contains("/^a$/")
                    && error.contains("line 3"),
                "{target}: {error}"
            );
        }
        let identity = translate(&input, "typescript", "typescript", Mode::default()).unwrap();
        assert!(identity.contains(call), "{identity}");
    }
}

fn validator() -> String {
    format!(
        "function valid(value: string): boolean {{\n  const pattern = {LITERAL};\n  return pattern.test(value);\n}}"
    )
}

#[test]
fn sqlite_recovers_the_predicate_only_from_the_complete_query() {
    let sql = translate(&validator(), "typescript", "sql", Mode::default()).unwrap();
    assert!(sql.contains("hex(CAST(:value AS BLOB))"));
    assert!(sql.contains("run >= 1 AND run = pos AND pos * width = length(bytes)"));
    let read = |query: &str| translate(query, "sql", "typescript", Mode::default());
    let restored = read(&sql).unwrap();
    assert!(
        restored.contains("function valid(value: string): boolean"),
        "{restored}"
    );
    assert!(
        restored.contains(&format!("{LITERAL}.test(value)")),
        "{restored}"
    );
    for changed in [
        sql.replace("run >= 1", "run >= 0"),
        sql.replace("4 - low", "low"),
        format!("{sql}SELECT 1;"),
    ] {
        assert!(read(&changed).is_err());
    }
}

#[test]
fn python_scans_the_input_with_a_portable_predicate() {
    let python = translate(&validator(), "typescript", "python", Mode::default()).unwrap();
    assert!(python.contains("def valid(value):"), "{python}");
    assert!(python.contains("ut_scalar_compare(symbol,"), "{python}");
    assert!(
        python.contains("return run >= 1 and run == size"),
        "{python}"
    );
}

#[test]
fn keeps_conditional_reassignment_of_the_regex_in_the_target_program() {
    let source = "function valid(value: string, change: boolean): boolean {
        let pattern = /^a$/;
        if (change) { pattern = /^b$/; }
        return pattern.test(value);
    }";
    let python = translate(source, "typescript", "python", Mode::default()).unwrap();
    assert!(python.contains("pattern = 0"), "{python}");
    assert!(
        python.contains("if change:\n        pattern = 1"),
        "{python}"
    );
    assert!(
        python.contains("return regexSelect(pattern, value)"),
        "{python}"
    );
    for index in [0, 1] {
        let branch = format!(
            "if choice == {index}:\n        return regexMatch{}(subject)",
            index + 1
        );
        assert!(python.contains(&branch), "{python}");
    }
}

#[test]
fn isolates_shadowed_mutable_regex_bindings_in_python() {
    let source = "function valid(value: string, change: boolean): boolean {
        let pattern = /^a$/;
        if (change) {
            let pattern = /^b$/;
            pattern = /^c$/;
            if (pattern.test(value)) { return true; }
        }
        return pattern.test(value);
    }";
    let python = translate(source, "typescript", "python", Mode::default()).unwrap();
    assert!(python.contains("pattern = 0"), "{python}");
    assert!(python.contains("regexChoice = 1"), "{python}");
    assert!(python.contains("regexChoice = 2"), "{python}");
    assert!(
        python.contains("if regexSelect(regexChoice, value)"),
        "{python}"
    );
    assert!(
        python.contains("return regexSelect(pattern, value)"),
        "{python}"
    );
}

#[test]
fn reports_the_pattern_and_use_site_for_unsupported_first_class_regex_values() {
    for input in [
        "function get() {\n  return /^a$/;\n}",
        "const p = /^a$/;\nfunction get() { return p; }",
        "function get() { const p = /^a$/;\n  return p;\n}",
    ] {
        for target in ["python", "sql"] {
            let error = translate(input, "typescript", target, Mode::default())
                .unwrap_err()
                .to_string();
            assert!(
                error.contains("Unsupported regex value /^a$/") && error.contains("line 2"),
                "{error}"
            );
        }
        let output = translate(input, "typescript", "typescript", Mode::default()).unwrap();
        assert!(output.contains("/^a$/"), "{output}");
    }
}

#[test]
fn types_kova_counters_and_printed_literals_and_imports_utf8_helpers() {
    let source = format!(
        r#"{}
if (valid("abc")) {{ console.log(1); }} else {{ console.log(-1); }}"#,
        validator()
    );
    let output = translate(&source, "typescript", "kova", Mode::default()).unwrap();
    assert!(output.contains("import std::utf8"));
    assert!(output.contains("i64(utf8::count(text))"));
    assert!(output.contains("var run: i64 = 0"));
    assert!(output.contains("${i64(-1)}"));
    let js = translate(&output, "kova", "javascript", Mode::default()).unwrap();
    assert!(js.contains("console.log(-1)"));
    assert!(js.contains("console.log(1)"));
}

#[test]
fn types_blood_counters_and_numeric_interpolations() {
    let source = format!(
        r#"{}
if (valid("abc")) {{ console.log(1.25); }} else {{ console.log(-1); }}"#,
        validator()
    );
    let output = translate(&source, "typescript", "blood", Mode::default()).unwrap();
    assert!(output.contains("let run: i64 = 0"));
    assert!(output.contains("${-1i64}"));
    assert!(output.contains("${1.25f64}"));
    let js = translate(&output, "blood", "javascript", Mode::default()).unwrap();
    assert!(js.contains("console.log(-1)"));
    assert!(js.contains("console.log(1.25)"));
}

#[test]
fn reports_unsupported_regex_properties_before_removing_their_bindings() {
    for input in [
        "const p = /^a$/;\nfunction get() { return p.source; }",
        "function get() { const p = /^a$/;\n  return p.flags;\n}",
        "function get() {\n  return /^a$/.source;\n}",
    ] {
        for target in ["python", "elixir"] {
            let error = translate(input, "typescript", target, Mode::default())
                .unwrap_err()
                .to_string();
            assert!(
                error.contains("Unsupported regex property")
                    && error.contains("on /^a$/")
                    && error.contains("line 2"),
                "{error}"
            );
        }
        let property = if input.contains(".flags") {
            ".flags"
        } else {
            ".source"
        };
        let identity = translate(input, "typescript", "typescript", Mode::default()).unwrap();
        assert!(identity.contains(property), "{identity}");
    }
}

#[test]
fn inlines_only_lexically_captured_regex_values_in_elixir() {
    let declaration = format!("const pattern = {LITERAL};");
    let getter = "function get() { return pattern; }";
    for source in [
        format!("{declaration}\n{getter}"),
        format!("{getter}\n{declaration}"),
    ] {
        let output = elixir(&source);
        assert!(
            output.contains(&format!("def get() do\n        {SIGIL}")),
            "{output}"
        );
        assert!(!output.contains("pattern ="), "{output}");
        let identity = translate(&source, "typescript", "typescript", Mode::default()).unwrap();
        assert!(identity.contains("return pattern;"), "{identity}");
    }
    let shadow = "function get(pattern: string): string { return pattern; }";
    let output = elixir(&format!("{declaration}\n{shadow}"));
    assert!(
        output.contains("def get(pattern) do\n        pattern"),
        "{output}"
    );
    let error = translate(
        &format!("let pattern = /^a$/;\npattern = /^b$/;\n{getter}"),
        "typescript",
        "elixir",
        Mode::default(),
    )
    .unwrap_err()
    .to_string();
    assert!(
        error.contains("Unsupported regex capture")
            && error.contains("/^b$/")
            && error.contains("line 3"),
        "{error}"
    );
}

#[test]
fn preserves_an_independent_declaration_with_the_same_regex() {
    for (declaration, receiver) in [
        (format!("const pattern = {LITERAL};"), "pattern"),
        (String::new(), LITERAL),
    ] {
        let source = format!(
            "const extra = {LITERAL}; {declaration}\nfunction test(v: string): boolean {{ return {receiver}.test(v); }}"
        );
        let output = elixir(&source);
        assert!(output.contains(&format!("extra = {SIGIL}")), "{output}");
        assert!(!output.contains("pattern ="), "{output}");
        assert!(
            output.contains(&format!("Regex.match?({SIGIL}, v)")),
            "{output}"
        );
    }
}

#[test]
fn ignores_shadowing_parameters_when_checking_regex_uses_in_main() {
    let source = format!(
        "const pattern = {LITERAL};\nfunction get() {{ return pattern; }}\nfunction echo(pattern: string): string {{ return pattern; }}"
    );
    let output = elixir(&source);
    assert!(!output.contains("pattern ="), "{output}");
    let output = elixir(&format!("{source}\nconst valid = pattern.test(\"abc\");"));
    assert!(output.contains(&format!("pattern = {SIGIL}")), "{output}");
    assert!(
        output.contains("Regex.match?(pattern, \"abc\")"),
        "{output}"
    );
}

#[test]
fn reads_a_multiline_regex_initializer_used_by_an_exported_validator() {
    let source = format!(
        "const pattern: RegExp =\n  {LITERAL};\nexport function valid(value: string): boolean {{ return pattern.test(value); }}"
    );
    let output = elixir(&source);
    assert!(output.contains("def valid(value) do"), "{output}");
    assert!(
        output.contains(&format!("Regex.match?({SIGIL}, value)")),
        "{output}"
    );
    assert!(!output.contains("pattern ="), "{output}");
    let error = translate(
        &source.replace(LITERAL, "/a/g"),
        "typescript",
        "elixir",
        Mode::default(),
    )
    .unwrap_err()
    .to_string();
    assert!(
        error.contains("Unsupported regex literal /a/g") && error.contains("line 2"),
        "{error}"
    );
}

#[test]
fn translates_a_standalone_regex_to_a_parameterized_sql_predicate() {
    let source = format!("const pattern = {LITERAL};");
    let sql = translate(&source, "typescript", "sql", Mode::default()).unwrap();
    assert!(sql.contains(":subject"), "{sql}");
    let js = translate(&sql, "sql", "javascript", Mode::default()).unwrap();
    assert!(js.contains("function pattern(subject)"), "{js}");
    assert!(
        js.contains(&format!("return {LITERAL}.test(subject)")),
        "{js}"
    );
}

#[test]
fn locates_computed_regex_properties_and_subjects_needing_js_coercion() {
    let calls = [
        "42",
        "40 + 2",
        "true",
        "[0]",
        "pattern",
        "alias.test(value)",
    ]
    .map(|subject| {
        (
            format!("alias.test({subject})"),
            "test with non-text subject on",
        )
    });
    for (operation, reason) in [
        (r#"alias["test"](value)"#.to_owned(), "computed property on"),
        ("alias[0]".to_owned(), "computed property on"),
    ]
    .into_iter()
    .chain(calls)
    {
        let source = format!(
            "function valid(value: string): boolean {{
  const pattern = {LITERAL};
  const alias = pattern;
  return {operation};
}}"
        );
        for target in ["elixir", "python", "sql"] {
            let error = translate(&source, "typescript", target, Mode::default())
                .unwrap_err()
                .to_string();
            assert!(
                error.contains(&format!("Unsupported regex {reason} {LITERAL}"))
                    && error.contains("line 4"),
                "{error}"
            );
        }
        let identity = translate(&source, "typescript", "typescript", Mode::default()).unwrap();
        assert!(identity.contains(LITERAL));
    }
}

#[test]
fn infers_a_string_on_elixir_readback_without_replacing_numeric_subjects() {
    let source = format!(
        "function valid(value: string): boolean {{
  const pattern = {LITERAL};
  return pattern.test(value);
}}"
    );
    let untyped = source.replace("value: string", "value");
    let typed = "function valid(value: string): boolean";
    assert!(reverse(&elixir(&source)).contains(typed));
    let identity = |s: &str| translate(s, "typescript", "typescript", Mode::default()).unwrap();
    assert!(identity(&untyped).contains(typed));
    let rejects = |s: &str| {
        let error = translate(s, "typescript", "elixir", Mode::default())
            .unwrap_err()
            .to_string();
        assert!(
            error.contains(&format!(
                "Unsupported regex test with non-text subject on {LITERAL}"
            )) && error.contains("line 3"),
            "{error}"
        );
    };
    for ty in ["number", "boolean", "number[]"] {
        let annotated = source.replace("value: string", &format!("value: {ty}"));
        assert!(identity(&annotated).contains(&format!("value: {ty}")));
        rejects(&annotated);
    }
    rejects(&format!("{untyped}\nconsole.log(valid(42));"));
    assert!(
        elixir(&format!("{untyped}\nconsole.log(valid(\"ok\"));"))
            .contains("Regex.match?(pattern, value)")
    );
}
