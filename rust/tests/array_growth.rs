mod support;

#[path = "array_growth/conditional_growth.rs"]
mod conditional_growth;
#[path = "array_growth/container_mutations.rs"]
mod container_mutations;

use universal_translator::{Mode, Translator};

#[test]
fn reads_php_empty_subscript_stores_as_append_in_both_editions() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for id in ["php", "php@5"] {
        let read = |tail: &str| translator.to_meta(&format!("<?php $items = array(7); {tail}"), id);
        let append = read("$items[] = 1 + 2;").unwrap();
        let call = read("array_push($items, 1 + 2);").unwrap();
        assert_eq!(meaning_difference(&call, &append), None);
        let store = read("$items[0] = 3;").unwrap();
        assert!(meaning_difference(&store, &append).is_some());
        for bad in [
            "items[] = 3;",
            "$items[] += 3;",
            "$items[]++;",
            "$items[] = ;",
        ] {
            assert!(read(bad).is_err(), "{bad}");
        }
    }
    assert!(translator.to_meta("items[] = 1;", "javascript").is_err());
}

#[test]
fn returns_filled_arrays_with_the_declared_element_type() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for target in [
        "ada",
        "fortran",
        "pascal",
        "vb",
        "cpp",
        "lua",
        "lua@5.1",
        "javascript@es5",
        "c",
        "objc",
    ] {
        for fill in ["0.0", "3"] {
            let source = format!(
                "function makeRow(n) {{ return new Array(n + 2).fill({fill}); }} const data = makeRow(5); console.log(data[0]);"
            );
            let expected = translator.to_meta(&source, "javascript").unwrap();
            let written = translator
                .translate(&source, "javascript", target, Mode::default())
                .unwrap();
            if target == "fortran" {
                let element = if fill == "0.0" { "real" } else { "integer" };
                assert!(
                    written.contains("recursive function make_row(n) result(make_row_result)"),
                    "{written}"
                );
                assert!(
                    written.contains(&format!(
                        "{element}(8), allocatable, dimension(:) :: make_row_result"
                    )),
                    "{written}"
                );
            }
            let read = translator.to_meta(&written, target).unwrap();
            assert_eq!(meaning_difference(&expected, &read), None, "{written}");
        }
    }
}

#[test]
fn forwards_real_c_buffers_without_shadowing_parameters() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = "function seed(utarrayresult1) { return new Array(utarrayresult1 + 1).fill(0.0); } function again(n) { return seed(n); } let data = again(3); data[0] = 2.5; data = again(4); console.log(data[0]);";
    let expected = translator.to_meta(source, "javascript").unwrap();
    let written = translator
        .translate(source, "javascript", "c", Mode::default())
        .unwrap();
    assert!(written.contains("utarrayresult2"), "{written}");
    let read = translator.to_meta(&written, "c").unwrap();
    assert_eq!(meaning_difference(&expected, &read), None, "{written}");
}

#[test]
fn boxes_filled_fortran_text_arrays_before_wider_assignments() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"function first(n) { const words = new Array(n).fill(""); words[0] = label("one"); return words[0]; } function label(s) { return s + "!"; } console.log(first(2));"#;
    let written = translator
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(
        written.contains("type(ut_key), allocatable, dimension(:) :: words"),
        "{written}"
    );
    assert!(written.contains("ut_make_key(label('one'))"), "{written}");
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
}

#[test]
fn preserves_variable_width_fortran_text_arrays_and_nested_output() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"function pick(labels) {
  console.log(labels.length);
  if (labels.length > 0) { return labels[0]; }
  return "";
}
console.log(pick([]));
console.log(pick(["a  ", "longer"]));"#;
    let written = translator
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(
        written.contains("type(ut_key), dimension(:) :: labels"),
        "{written}"
    );
    assert!(
        written.contains("call print_line(pick([ut_key ::]))"),
        "{written}"
    );
    assert!(written.contains("ut_key('a  ')"), "{written}");
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
}

#[test]
fn protects_fortran_control_characters_across_internal_functions() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"const ut_text_cr = "a\rb";
function sample() { return "\t\r\n"; }
console.log(ut_text_cr + sample());"#;
    let written = translator
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(!written.contains(['\r', '\t']), "{written}");
    assert!(
        written.contains("ut_text_cr2 => c_carriage_return"),
        "{written}"
    );
    assert!(
        written.contains("ut_text_tab => c_horizontal_tab"),
        "{written}"
    );
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
}

#[test]
fn continues_long_fortran_literals_without_changing_spaces_or_unicode() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let text = " é😊 & it's ! ".repeat(48);
    let source = format!(r#"console.log("{text}");"#);
    let meta = translator.to_meta(&source, "javascript").unwrap();
    let written = translator
        .translate(&source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(written.contains("&\n    &"));
    assert!(written.lines().all(|line| line.len() <= 132), "{written}");
    let read = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&meta, &read), None, "{written}");
    let invalid = "program main\nprint *, 'first&\n second'\nend program main\n";
    assert!(translator.to_meta(invalid, "fortran").is_err());
}

#[test]
fn wraps_fortran_expressions_outside_quoted_text() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let values = [r#""a b'c""#; 36].join(", ");
    let condition = (0..16)
        .map(|i| format!("n === {i}"))
        .collect::<Vec<_>>()
        .join(" || ");
    let source = format!(
        r#"function pick(labels, n) {{ if ({condition}) {{ return labels[n]; }} return "?"; }} console.log(pick([{values}], 1));"#
    );
    let meta = translator.to_meta(&source, "javascript").unwrap();
    let written = translator
        .translate(&source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(written.lines().all(|line| line.len() <= 132), "{written}");
    assert!(written.contains("'a b''c'"), "{written}");
    let read = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&meta, &read), None, "{written}");
}

#[test]
fn separates_objc_argument_collections_from_local_text_arrays() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"const args = process.argv.slice(2); const labels=["A","B"];console.log(args[0]); console.log(labels[0]);"#;
    let meta = translator.to_meta(source, "javascript").unwrap();
    let written = translator
        .translate(source, "javascript", "objc", Mode::default())
        .unwrap();
    assert!(written.contains("[[args at:0] str]"), "{written}");
    assert!(written.contains("labels[0]"), "{written}");
    let read = translator.to_meta(&written, "objc").unwrap();
    assert_eq!(meaning_difference(&meta, &read), None, "{written}");
}

#[test]
fn passes_character_arrays_to_a_function() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source =
        r#"function pick(items, i) { return items[i]; } console.log(pick(["A", "B"], 1));"#;
    let expected = translator.to_meta(source, "javascript").unwrap();
    for (target, marker) in [
        ("objc", "(const char *[])"),
        ("fortran", "character(len=*), dimension(:)"),
    ] {
        let written = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(written.contains(marker), "{written}");
        let read = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&expected, &read), None, "{written}");
    }
}

#[test]
fn zig_preserves_text_array_size_and_element_type() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for values in [r#"["a", "b"]"#, r#"new Array(2).fill("")"#] {
        let source =
            format!("const labels = {values}; console.log(labels.length); console.log(labels[0]);");
        let expected = translator.to_meta(&source, "javascript").unwrap();
        let written = translator
            .translate(&source, "javascript", "zig", Mode::default())
            .unwrap();
        assert!(written.contains("[]const u8"), "{written}");
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&written, "zig").unwrap()),
            None,
            "{written}"
        );
    }
}

#[test]
fn zig_grows_only_owned_slices() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        "const a = [1]; if (true) a.push(a[0] + 1); console.log(a[1]);",
        "const a = []; a.push(2.5); console.log(a[0]);",
        r#"const a = ["text"]; a.push("hello"); console.log(a[1]);"#,
        "const a = new Array(2).fill(0); a.push(7); console.log(a[2]);",
        "function make() { const a = []; a.push(3); return a; } const xs = make(); xs.push(7); console.log(xs[1]);",
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        let written = translator
            .translate(source, "javascript", "zig", Mode::default())
            .unwrap();
        assert!(written.contains("common_library.appendValue("), "{written}");
        assert!(
            written.contains("defer common_library.releaseInput();"),
            "{written}"
        );
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&written, "zig").unwrap()),
            None,
            "{written}"
        );
    }
    let alias = "const a = [1]; const b = a; a.push(2); console.log(b.length);";
    assert!(
        translator
            .translate(alias, "javascript", "zig", Mode::default())
            .unwrap_err()
            .to_string()
            .contains("array-growth")
    );
    let foreign = "const common_library = @import(\"unrelated.zig\");\npub fn main() void { var a = .{1}; a = common_library.appendValue(a, 2); }";
    let meta = translator.to_meta(foreign, "zig").unwrap();
    assert!(
        !universal_translator::meta::ontology::terms_of(&meta).contains("array-growth"),
        "{meta:?}"
    );
}

#[test]
fn empty_list_element_from_append() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for (value, kind) in [("\"hello\"", "String"), ("1.25", "double")] {
        let source = format!("const a = []; if (true) {{ a.push({value}); }} console.log(a[0]);");
        let expected = translator.to_meta(&source, "javascript").unwrap();
        let written = translator
            .translate(&source, "javascript", "dart", Mode::default())
            .unwrap();
        assert!(
            written.contains(&format!("List<{kind}> a = []")),
            "{written}"
        );
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&written, "dart").unwrap()),
            None,
            "{written}"
        );
    }
}

#[test]
fn dart_grows_lists_and_preserves_fixed_or_unknown_receivers() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        "const a = [1]; if (true) a.push(2); console.log(a[1]);",
        "const a = new Array(2).fill(0); a.push(7); console.log(a[2]);",
        "function make() { const a = []; return a; } const xs = make(); xs.push(7); console.log(xs[0]);",
        "const a = [1]; const b = a; a.push(2); console.log(b.length);",
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        let written = translator
            .translate(source, "javascript", "dart", Mode::default())
            .unwrap();
        assert!(written.contains(".add("), "{written}");
        if source.contains("= []") {
            assert!(written.contains("List<int> a = []"), "{written}");
        }
        if source.contains(".fill(") {
            assert!(written.contains("growable: true"), "{written}");
        }
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&written, "dart").unwrap()),
            None,
            "{written}"
        );
    }
    for source in [
        "void main() { final a = List.filled(2, 0); a.add(1); }",
        "void main() { final a = List.filled(2, 0, growable: false); a.add(1); }",
        "void main() { final a = [1]; a.add(2, 3); }",
        "void main() { final a = [1]; final b = a.add(2); }",
        "void main() { final a = getSet(); a.add(2); }",
        "void main() { events.add(2); }",
    ] {
        let meta = translator.to_meta(source, "dart").unwrap();
        assert!(
            !universal_translator::meta::ontology::terms_of(&meta).contains("array-growth"),
            "{source}"
        );
    }
}

#[test]
fn julia_array_appends_and_lexical_bindings() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        "const a = [1]; a.push(2); console.log(a[1]);",
        "function make() { const a = []; return a; } const xs = make(); xs.push(7);",
        "const length = 2; const a = [3]; console.log(length + a.length);",
        "const dog = 1; const Dog = 2; const Δ = 3; console.log(dog + Dog + Δ);",
        "function compose(f, g) { return (x) => f(g(x)); } function inc(x) { return x + 1; } console.log(compose(inc, inc)(4));",
        "const data = [1]; for (const x of data) { console.log(x); } const x = 2; console.log(x);",
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        let written = translator
            .translate(source, "javascript", "julia", Mode::default())
            .unwrap();
        if source.contains(".push(") {
            assert!(written.contains("push!("), "{written}");
        }
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&written, "julia").unwrap()),
            None,
            "{written}"
        );
    }
    for source in [
        "a = [1]\npush!(a, 2, 3)",
        "a = [1]\nb = push!(a, 4)",
        "function push!(a, b)\n    return b\nend\na = [1]\npush!(a, 4)",
        "function run(push!)\n    a = [1]\n    push!(a, 4)\nend",
    ] {
        let meta = translator.to_meta(source, "julia").unwrap();
        assert!(!universal_translator::meta::ontology::terms_of(&meta).contains("array-growth"));
    }
}

#[test]
fn r_widens_sequence_elements_before_integer_products_overflow() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        "function powers(limit) { for (let k=1; k<limit; k++) { console.log(k*k*k*k*k); } } powers(250);",
        "for (let k=150; k<155; k++) { console.log(k*k*k*k*k); }",
    ] {
        let written = translator
            .translate(source, "javascript", "r", Mode::default())
            .unwrap();
        assert!(written.contains(" in base::as.double("), "{written}");
        let expected = translator.to_meta(source, "javascript").unwrap();
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&written, "r").unwrap()),
            None,
            "{written}"
        );
    }
}

#[test]
fn r_grows_vectors_and_preserves_returned_arrays_and_arguments() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        "const data = [1]; for (const x of data) { console.log(x); } for (const y of data) { const x = y+1; console.log(x); }",
        "const values = [1]; values.push(7); console.log(values[1]);",
        "function make() { const a = []; a.push(2); return a; } const xs = make(); xs.push(7);",
        "const args = process.argv.slice(2); console.log(args[0]);",
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        let written = translator
            .translate(source, "javascript", "r", Mode::default())
            .unwrap();
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&written, "r").unwrap()),
            None,
            "{written}"
        );
    }
}

#[test]
fn lua_and_r_appends_closures_text_arguments_and_distinct_names() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        "function series(n) { let total = 0; for (let i=0; i<n; i++){total+=i;}return total;}console.log(series(0));console.log(series(4));",
        "const table = []; table.push(7); console.log(table[0]);",
        "function compose(f, g) { return (x) => f(g(x)); } function inc(x) { return x + 1; } console.log(compose(inc, inc)(4));",
        "function format(n) { return `${n}`; } console.log(format(7));",
        "const dog = 1; const Dog = 2; const Δ = 3; console.log(dog + Dog + Δ);",
        "const args = process.argv.slice(2); console.log(args[0]);",
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        for target in ["lua", "lua@5.1", "r"] {
            let written = translator
                .translate(source, "javascript", target, Mode::default())
                .unwrap();
            if target != "r" && source.contains("table.push") {
                assert!(written.contains("table.insert("), "{written}");
            }
            assert_eq!(
                meaning_difference(&meta, &translator.to_meta(&written, target).unwrap()),
                None,
                "{written}"
            );
        }
    }
}

#[test]
fn lua_indexed_insert_and_shadowed_table_are_not_appends() {
    let translator = Translator::new();
    for source in [
        "local a = {1}\ntable.insert(a, 1, 7)",
        "local table = {}\nlocal a = {1}\ntable.insert(a, 7)",
    ] {
        let meta = translator.to_meta(source, "lua").unwrap();
        assert!(!universal_translator::meta::ontology::terms_of(&meta).contains("array-growth"));
    }
}

#[test]
fn appends_to_list_results_and_file_bytes() {
    let translator = Translator::new();
    for (language, source) in [
        (
            "javascript",
            "function make() { const a = []; return a; } const xs = make(); xs.push(7);",
        ),
        (
            "python",
            "def make():\n    a = []\n    return a\nxs = make()\nxs.append(7)",
        ),
        (
            "elixir",
            "defmodule Main do\n  def make() do\n    a = []\n    a = List.insert_at(a, -1, 1)\n    a\n  end\n  def main() do\n    xs = make()\n    xs = List.insert_at(xs, -1, 7)\n  end\nend\nMain.main()\n",
        ),
        (
            "go",
            "func makeList() []int { return []int{1} }\nfunc main() { xs := makeList()\n xs = append(xs, 7) }",
        ),
        (
            "rust",
            "fn make() -> Vec<i64> { let a = vec![1]; return a; } fn main() { let mut xs = make(); xs.push(7); }",
        ),
        (
            "javascript",
            "import { readFileBytes } from \"./common-library.mjs\";\nconst xs = readFileBytes(\"bytes.bin\"); xs.push(7);",
        ),
    ] {
        let (target, call) = if language == "python" {
            ("javascript", "xs.push(7)")
        } else {
            ("python", "xs.append(7)")
        };
        let output = translator
            .translate(source, language, target, Mode::default())
            .unwrap();
        assert!(output.contains(call), "{output}");
    }
}

#[test]
fn leaves_uncertain_results_unresolved() {
    let translator = Translator::new();
    for body in [
        "if (true) return [];",
        "return 1;",
        "if (true) return []; return 1;",
        "let a = []; a = 1; return a;",
        "let a = []; if (true) { let a = 1; return a; } return a;",
    ] {
        let source = format!("function make() {{ {body} }} const xs = make(); xs.push(7);");
        let err = translator
            .translate(&source, "javascript", "python", Mode::default())
            .unwrap_err();
        assert!(
            err.to_string().contains("does not support unknown-member"),
            "{err}"
        );
    }
}

#[test]
fn copies_a_rust_vector_before_a_local_mutation() {
    let source = r#"fn main() {
        let index = 0;
        let a = vec![5, 8];
        let mut b = a.clone();
        b[index] = 9;
        b.push(11);
        println!("{}", a[index]);
        println!("{}", b[index]);
    }"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "rust").unwrap();
    let statements = meta.node("main").unwrap().nodes("statements");
    assert!(statements[2].node("value").unwrap().is("NewArray"));
    assert_ne!(statements[3].str("variable"), Some("index"));
    for to in ["python", "go", "javascript", "rust"] {
        let output = translator
            .translate(source, "rust", to, Mode::default())
            .unwrap();
        let reread = translator.to_meta(&output, to).unwrap();
        assert_eq!(
            universal_translator::translator::meaning_difference(&meta, &reread),
            None,
            "{output}"
        );
    }
    let scalar =
        r#"fn main() { let s = String::from("a"); let b = s.clone(); println!("{}", b); }"#;
    assert!(
        translator
            .translate(scalar, "rust", "python", Mode::default())
            .unwrap()
            .contains("b = s")
    );
}

#[test]
fn copies_empty_text_and_real_vectors_without_shadowing_a_local() {
    let translator = Translator::new();
    for (items, vector, kind) in [
        ("", "Vec<i64>", "array"),
        (r#"String::from("Hi")"#, "Vec<String>", "array<text>"),
        ("1.5, 2.7", "Vec<f64>", "array<real>"),
    ] {
        let source = format!(
            r#"fn main() {{
            let copyindex0 = 0;
            let a: {vector} = vec![{items}];
            let b = a.clone();
            println!("{{}}", b.len());
            println!("{{}}", copyindex0);
        }}"#
        );
        let meta = translator.to_meta(&source, "rust").unwrap();
        let statements = meta.node("main").unwrap().nodes("statements");
        assert_eq!(statements[2].node("value").unwrap().str("type"), Some(kind));
        assert_ne!(statements[3].str("variable"), Some("copyindex0"));
        for to in ["python", "go", "javascript", "rust"] {
            let output = translator
                .translate(&source, "rust", to, Mode::default())
                .unwrap();
            let reread = translator.to_meta(&output, to).unwrap();
            assert_eq!(
                universal_translator::translator::meaning_difference(&meta, &reread),
                None,
                "{output}"
            );
        }
    }
}

const DYNAMIC: &str = "function build(n) { const a = [7]; a.push(9); while (n > 0) { if (n % 2 === 0) a.push(n); n -= 1; } return a; } const b = build(12); b.push(0); console.log(b.length);";
#[test]
fn grows_owned_c_arrays_with_logical_lengths() {
    let translator = Translator::new();
    let meta = translator.to_meta(DYNAMIC, "javascript").unwrap();
    let output = translator
        .translate(DYNAMIC, "javascript", "c", Mode::default())
        .unwrap();
    assert!(output.contains("ut_heap_push(a, n)"));
    assert!(output.contains("ut_heap_length(b)"));
    for program in [&output, &output.replace('\n', "\r\n")] {
        let read = translator.to_meta(program, "c").unwrap();
        assert_eq!(
            universal_translator::translator::meaning_difference(&meta, &read),
            None
        );
    }
    for (from, to) in [
        ("length(b)", "size(b)"),
        ("push(a, n)", "push(b, n)"),
        ("item->length++", "item->length"),
    ] {
        let edit = output.replacen(from, to, 1);
        assert_ne!(edit, output);
        assert!(translator.to_meta(&edit, "c").is_err());
    }
}

#[test]
fn rejects_aliases_and_reassignments_in_resizable_storage() {
    let translator = Translator::new();
    for edit in ["const other = a;", "a = [3];"] {
        let source = format!("let a = []; {edit} if (true) a.push(2); console.log(a.length);");
        let err = translator
            .translate(&source, "javascript", "c", Mode::default())
            .unwrap_err();
        assert!(err.to_string().contains("array-growth"), "{err}");
    }
}

#[test]
fn java_resize_requires_a_write_to_the_new_slot() {
    let translator = Translator::new();
    for source in [DYNAMIC, &DYNAMIC.replace("a.push(9)", "a.push(3000000000)")] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let output = translator
            .translate(source, "javascript", "java", Mode::default())
            .unwrap();
        assert!(output.contains("java.util.Arrays.copyOf(a, "));
        if source != DYNAMIC {
            assert!(output.contains("copyOf(a, Math.toIntExact(a.length + 1L))"));
        }
        let read = translator.to_meta(&output, "java").unwrap();
        assert_eq!(
            universal_translator::translator::meaning_difference(&meta, &read),
            None
        );
        for fragment in ["a.length + 1", "a.length - 1"] {
            let edit = output.replacen(fragment, &fragment.replace('1', "2"), 1);
            assert_ne!(edit, output);
            let broken = translator.to_meta(&edit, "java").unwrap();
            assert!(universal_translator::translator::meaning_difference(&meta, &broken).is_some());
        }
    }
}

#[test]
fn resizes_text_real_and_integer_arrays_without_changing_element_types() {
    let source = r#"const labels = ["first", "🐝"];
    const weights = [1.5];
    const numbers = [7];
    if (labels.length === 2) {
      labels.push("São Paulo");
      weights.push(2.75);
      numbers.push(8);
    }
    console.log(labels[2]);
    console.log(weights[1]);
    console.log(numbers[1]);"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "javascript").unwrap();
    for target in ["c", "objc", "java"] {
        let output = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        let marker = if target != "java" {
            "ut_heap_strings(labels,"
        } else {
            "copyOf(labels,"
        };
        assert!(output.contains(marker));
        let read = translator.to_meta(&output, target).unwrap();
        assert_eq!(
            universal_translator::translator::meaning_difference(&meta, &read),
            None
        );
        if target != "java" {
            let edit = output.replace("sizeof(*(a))", "sizeof(int)");
            assert!(translator.to_meta(&edit, target).is_err());
        }
    }
}

#[test]
fn distinguishes_array_parameters_from_callbacks_of_the_same_name() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        "function first(data) { return data[0]; } function twice(x) { return 2.0*x; } function run(data, x) { return data(x); } console.log(run(twice, first([1.5])));",
        "function first(data) { return data[0]; } function twice(x) { return 2.0*x; } function run(data, x) { return data(x); } const data = [1.5]; console.log(run(twice, first(data)));",
        "function first(data) { return data[0]; } console.log(first([1.5]));",
        "const a = [1]; const b = []; b.push(a[0]); b.push(5); console.log(b[0]);",
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        for target in ["scala", "scala@2.9", "vb", "ada"] {
            let output = translator
                .translate(source, "javascript", target, Mode::default())
                .unwrap();
            assert_eq!(
                meaning_difference(&expected, &translator.to_meta(&output, target).unwrap()),
                None,
                "{output}"
            );
        }
    }
}

#[test]
fn allows_iteration_after_growth_but_rejects_appending_during_iteration() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = "const a = [1]; if (true) { a.push(2); } for (const x of a) { console.log(x); }";
    let expected = translator.to_meta(source, "javascript").unwrap();
    let during = source.replace("console.log(x);", "if (x === 1) { a.push(3); }");
    for target in ["scala", "scala@2.9", "kotlin", "csharp", "java", "groovy"] {
        let output = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&output, target).unwrap()),
            None,
            "{output}"
        );
        let error = translator
            .translate(&during, "javascript", target, Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("array-growth"), "{error}");
    }
}

#[test]
fn matches_only_owned_arrays_rebound_to_the_linked_append_result() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let sources = [
        DYNAMIC,
        r#"const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);"#,
    ];
    for target in [
        "csharp",
        "csharp@5",
        "vb",
        "scala",
        "scala@2.9",
        "kotlin",
        "groovy",
        "java@1.4",
        "java@5",
    ] {
        for source in sources {
            let meta = translator.to_meta(source, "javascript").unwrap();
            let output = translator
                .translate(source, "javascript", target, Mode::default())
                .unwrap();
            let marker = if source == DYNAMIC {
                "Value(a,"
            } else {
                "Value(labels,"
            };
            assert!(output.contains(marker), "{output}");
            let read = translator.to_meta(&output, target).unwrap();
            assert_eq!(meaning_difference(&meta, &read), None, "{output}");
            let changed = output.replacen(marker, "Value(other,", 1);
            let broken = translator.to_meta(&changed, target).unwrap();
            assert!(meaning_difference(&meta, &broken).is_some());
        }
        let alias = "const a = [1]; const b = a; if (true) a.push(2); console.log(b.length);";
        let err = translator
            .translate(alias, "javascript", target, Mode::default())
            .unwrap_err();
        assert!(err.to_string().contains("array-growth"), "{err}");
    }
}

#[test]
fn keeps_user_defined_kotlin_append_functions_as_calls() {
    let source = "fun utAppendValue(xs: IntArray, item: Int): IntArray { return xs }\nfun main() { var a = intArrayOf(1)\n a = utAppendValue(a, 2)\n println(a.size) }";
    let tree = Translator::new().to_meta(source, "kotlin").unwrap();
    assert!(
        !tree
            .node("main")
            .unwrap()
            .nodes("statements")
            .iter()
            .any(|s| s.is("ArrayAppend"))
    );
}

#[test]
fn grows_only_owned_d_arrays_with_a_singleton_concatenation() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        DYNAMIC,
        "const a = [1, 2]; if (true) a.push(a[0] + a[1]); console.log(a[2]);",
        r#"const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);"#,
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let output = translator
            .translate(source, "javascript", "d", Mode::default())
            .unwrap();
        assert!(output.contains(" ~= ["), "{output}");
        let read = translator.to_meta(&output, "d").unwrap();
        assert_eq!(meaning_difference(&meta, &read), None, "{output}");
        assert!(
            translator
                .to_meta(&output.replacen("~= [", "~= [0, ", 1), "d")
                .is_err()
        );
    }
    for body in ["long[] a = [1]; auto b = a;", "long a = 0;"] {
        assert!(
            translator
                .to_meta(&format!("void main() {{ {body} a ~= [2]; }}"), "d")
                .is_err()
        );
    }
    let alias = "const a = [1]; const b = a; if (true) a.push(2); console.log(b.length);";
    let err = translator
        .translate(alias, "javascript", "d", Mode::default())
        .unwrap_err();
    assert!(err.to_string().contains("array-growth"), "{err}");
}

#[test]
fn appends_only_at_the_end_of_owned_pascal_arrays() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        DYNAMIC,
        "const a = [1, 2]; a.push(a[0] + a[1]); a.push(a[2]); console.log(a[3]);",
        r#"const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);"#,
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let output = translator
            .translate(source, "javascript", "pascal", Mode::default())
            .unwrap();
        assert!(output.contains("System.Insert("), "{output}");
        let read = translator.to_meta(&output, "pascal").unwrap();
        assert_eq!(meaning_difference(&meta, &read), None, "{output}");
        let changed = output.replacen("System.Length(", "Other.Length(", 1);
        assert_ne!(changed, output);
        let broken = translator.to_meta(&changed, "pascal").unwrap();
        assert!(meaning_difference(&meta, &broken).is_some());
    }
    let alias = "const a = [1]; const b = a; a.push(2); console.log(b.length);";
    let err = translator
        .translate(alias, "javascript", "pascal", Mode::default())
        .unwrap_err();
    assert!(err.to_string().contains("array-growth"), "{err}");
}

#[test]
fn grows_owned_ada_arrays() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for source in [
        DYNAMIC,
        "const a = [1, 2]; a.push(a[0] + a[1]); a[2] = 4; a.push(a[2]); console.log(a[3]);",
        r#"const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);"#,
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let output = translator
            .translate(source, "javascript", "ada", Mode::default())
            .unwrap();
        assert!(output.contains(".Push ("), "{output}");
        if source.contains("labels") {
            assert!(output.contains("use Ada.Strings.Unbounded;"), "{output}");
        }
        let read = translator.to_meta(&output, "ada").unwrap();
        assert_eq!(meaning_difference(&meta, &read), None, "{output}");
        let changed = output.replacen("Common_Library.Growing_Arrays", "Other.Growing_Arrays", 1);
        assert_ne!(changed, output);
        assert!(translator.to_meta(&changed, "ada").is_err());
    }
    let alias = "const a = [1]; const b = a; a.push(2); console.log(b.length);";
    let err = translator
        .translate(alias, "javascript", "ada", Mode::default())
        .unwrap_err();
    assert!(err.to_string().contains("array-growth"), "{err}");
}

#[test]
fn d_initializes_returned_arrays_before_the_caller_reads_them() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for fill in ["0.0", "1.5", "7"] {
        let source = format!(
            "function fresh(n) {{ return new Array(n).fill({fill}); }}\nconst values = fresh(4);\nconsole.log(values[0]);"
        );
        let written = translator
            .translate(&source, "javascript", "d", Mode::default())
            .unwrap();
        assert!(written.contains(&format!("] = {fill};")), "{written}");
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let read = translator.to_meta(&written, "d").unwrap();
        assert_eq!(meaning_difference(&meta, &read), None, "{written}");
    }
}

#[test]
fn d_initializes_text_and_real_arrays() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for fill in ["\"\"", "\"ab\"", "0.0", "1.5"] {
        let source = format!("const data = new Array(3).fill({fill});\nconsole.log(data[0]);");
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let written = translator
            .translate(&source, "javascript", "d", Mode::default())
            .unwrap();
        if fill.starts_with('"') {
            assert!(written.contains("new string[3]"), "{written}");
        } else {
            assert!(written.contains("new double[3]"), "{written}");
            assert!(written.contains(&format!("] = {fill};")), "{written}");
        }
        let read = translator.to_meta(&written, "d").unwrap();
        assert_eq!(meaning_difference(&meta, &read), None, "{written}");
    }
}

#[test]
fn captures_the_original_rectangular_stride() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let prefix = "const rows = 3; let cols = 4; const utstride = 7;";
    for (language, source) in [
        (
            "javascript",
            "const cells = Array.from({ length: 3 }, () => new Array(4).fill(0)); console.log(cells[0][4]);",
        ),
        (
            "python",
            "cells = [[0] * 4 for i in range(3)] * 2\nprint(cells[0][1])",
        ),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
    let declaration = "const cells = Array.from({ length: rows }, () => new Array(cols).fill(0));";
    let source = format!(
        "{prefix} {declaration} cols = 1; cells[2][3] = utstride; console.log(cells[2][3]);"
    );
    let flat = format!(
        "{prefix} const utstride1 = cols; const cells = new Array(rows * utstride1).fill(0); cols = 1; cells[2 * utstride1 + 3] = utstride; console.log(cells[2 * utstride1 + 3]);"
    );
    let meta = translator.to_meta(&source, "javascript").unwrap();
    let expected = translator.to_meta(&flat, "javascript").unwrap();
    assert_eq!(meaning_difference(&meta, &expected), None);
    let output = translator
        .translate(&source, "javascript", "go", Mode::default())
        .unwrap();
    let read = translator.to_meta(&output, "go").unwrap();
    assert_eq!(meaning_difference(&meta, &read), None);
    for usage in [
        "const row = cells[0];",
        "cells[0] = [1];",
        "console.log(cells.length);",
        "cells[0][0][0] = 1;",
        "cells[0][index()] = 2;",
        "console.log(`${cells[0]}`);",
    ] {
        let input = format!("{prefix} {declaration} {usage}");
        let err = translator.to_meta(&input, "javascript").unwrap_err();
        assert!(err.to_string().contains("rectangular"), "{err}");
    }
    assert!(
        translator
            .to_meta(
                "n = 4\nitems = [[0] * n for n in range(n)]\nprint(items[0][1])",
                "python"
            )
            .is_err()
    );
}

#[test]
fn evaluates_a_destructured_return_once_without_capturing_source_variables() {
    use universal_translator::translator::meaning_difference;
    let t = Translator::new();
    let source = r#"function swapped(a, b) {
  console.log(a);
  return [b, a];
}
const utpair1 = 7;
const [first, second] = swapped(utpair1, 4);
console.log(first);
console.log(second);"#;
    let flat = r#"function swapped(a, b) {
  console.log(a);
  return [b, a];
}
const utpair1 = 7;
const utpair1Guard1 = swapped(utpair1, 4);
const first = utpair1Guard1[0];
const second = utpair1Guard1[1];
console.log(first);
console.log(second);"#;
    let meta = t.to_meta(source, "javascript").unwrap();
    assert_eq!(
        meaning_difference(&meta, &t.to_meta(flat, "javascript").unwrap()),
        None
    );
    for change in [
        source.replace("[b, a]", "[b]"),
        source.replace("[first, second]", "[first, first]"),
        source.replace("utpair1, 4", "utpair1"),
    ] {
        assert!(t.to_meta(&change, "javascript").is_err());
    }
}

#[test]
fn preserves_triple_results_across_typed_calls_and_rejects_tuple_escapes() {
    let t = Translator::new();
    let go = r#"package main
import "fmt"
func split(n int) (int, int, int) {
    return n - 1, n, n + 1
}
func main() {
    a, b, c := split(4)
    fmt.Println(a + b + c)
}"#;
    let rust = r#"fn split(n: i64) -> (i64, i64, i64) {
    return (n - 1, n, n + 1);
}
fn main() {
    let (a, b, c) = split(4);
    println!("{}", a + b + c);
}"#;
    assert!(
        t.translate(go, "go", "rust", Mode::default())
            .unwrap()
            .contains("-> Vec<i64>")
    );
    assert!(
        t.translate(rust, "rust", "go", Mode::default())
            .unwrap()
            .contains(") []int")
    );
    for (input, language) in [
        (go.replace("a, b, c :=", "a, b :="), "go"),
        (rust.replace("let (a, b, c)", "let triple"), "rust"),
    ] {
        let err = t.to_meta(&input, language).unwrap_err();
        assert!(err.to_string().contains("multiple result"), "{err}");
    }
}

#[test]
fn evaluates_fortran_integer_calls_before_starting_output() {
    use universal_translator::translator::meaning_difference;
    let t = Translator::new();
    let source = "function show(n) { console.log(n); return n + 1; } console.log(show(3));";
    let written = t
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(written.contains("call print_line(show(3_8))"), "{written}");
    let expected = t.to_meta(source, "javascript").unwrap();
    let actual = t.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
}

#[test]
fn uses_writable_fortran_arrays_and_checks_bounds_before_subscripts() {
    use universal_translator::translator::meaning_difference;
    let t = Translator::new();
    let source = r#"function increment(items) {
  let i = 0;
  while (i < items.length && (i === 0 || items[i] > 0)) {
    items[i] = items[i] + 1;
    i = i + 1;
  }
  if (i === items.length || items[i] < 0) { return i; }
  return 0;
}
console.log(increment([]));
console.log(increment([-3, 2]));
if (increment([-1, 2]) > 0) { console.log(1); }"#;
    let written = t
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    for fragment in [
        "integer(8) :: ut_actual1(0)",
        "ut_actual1 = [-3_8, 2_8]",
        "increment([-1_8, 2_8])",
        "if (.not. ut_guard) exit",
        "if (ut_guard .eqv. .false.) then",
    ] {
        assert!(written.contains(fragment), "{written}");
    }
    let expected = t.to_meta(source, "javascript").unwrap();
    let actual = t.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
    assert!(
        t.to_meta(
            &written.replace("ut_actual1(2)", "ut_actual1(3)"),
            "fortran"
        )
        .is_err()
    );
}

#[test]
fn round_trips_conditional_local_appends_and_refuses_aliases() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for target in ["fortran", "gml", "lean", "matlab"] {
        for source in [
            "const a = [7]; let i = 2; while (i < 6) { if (i > 3) a.push(i); i+=1; } console.log(a.length);",
            "let a=[]; if (true) a.push(2); console.log(a.length);",
        ] {
            let expected = translator.to_meta(source, "javascript").unwrap();
            let output = translator
                .translate(source, "javascript", target, Mode::default())
                .unwrap();
            assert_eq!(
                meaning_difference(&expected, &translator.to_meta(&output, target).unwrap()),
                None,
                "{target}"
            );
        }
        let alias = "let a=[]; const other = a; if (true) a.push(2); console.log(a.length);";
        let error = translator
            .translate(alias, "javascript", target, Mode::default())
            .unwrap_err();
        assert!(
            error.to_string().contains("array-growth"),
            "{target}: {error}"
        );
    }
}

#[test]
fn fortran_appends_unpadded_text_to_a_fixed_width_initializer() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let input = r#"const words = ["a"]; let next = "two words "; if (words.length > 0) words.push(next); console.log(words[1]);"#;
    let expected = translator.to_meta(input, "javascript").unwrap();
    let output = translator
        .translate(input, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(output.contains("call ut_append_text(words, next)"));
    assert_eq!(
        meaning_difference(&expected, &translator.to_meta(&output, "fortran").unwrap()),
        None
    );
    let wrong = output.replace("type(ut_key)", "character(len=1)");
    assert!(
        translator
            .to_meta(&wrong, "fortran")
            .unwrap_err()
            .to_string()
            .contains("Expected a ut_key array")
    );
    assert!(
        translator
            .to_meta(
                &output.replace("ut_append_text(words, next)", "ut_append_text(words)"),
                "fortran"
            )
            .is_err()
    );
}

#[test]
fn fortran_integer_constructor_checks_operand_declarations() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let input = "const data = [2]; const out = []; let sign = 0 - 1; if (sign < 0) out.push(sign * data[0]); console.log(out.length);";
    let expected = translator.to_meta(input, "javascript").unwrap();
    let output = translator
        .translate(input, "javascript", "fortran", Mode::default())
        .unwrap();
    assert_eq!(
        meaning_difference(&expected, &translator.to_meta(&output, "fortran").unwrap()),
        None
    );
    let real = output.replace("integer(8) :: sign", "real(8) :: sign");
    assert!(
        translator
            .to_meta(&real, "fortran")
            .unwrap_err()
            .to_string()
            .contains("Expected an integer array and scalar")
    );
}

#[test]
fn checks_signature_of_later_fortran_function_in_append() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let input = "const out = []; let x = 0 - 7; if (x < 0) out.push(48 + Math.floor(x / 2)); console.log(out[0]);";
    let expected = translator.to_meta(input, "javascript").unwrap();
    let output = translator
        .translate(input, "javascript", "fortran", Mode::default())
        .unwrap();
    assert_eq!(
        meaning_difference(&expected, &translator.to_meta(&output, "fortran").unwrap()),
        None
    );
    for changed in [
        output.replace("recursive integer(8)", "recursive real(8)"),
        output.replace("integer(8), value :: first", "real(8), value :: first"),
        output.replace("x, 2_8", "x"),
        output.replace("ut_integer_floor_divide(x", "missing(x"),
    ] {
        assert!(
            translator
                .to_meta(&changed, "fortran")
                .unwrap_err()
                .to_string()
                .contains("Expected an integer array and scalar")
        );
    }
}

#[test]
fn recognizes_growth_of_a_fresh_array_returned_by_a_function() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let input = "function clone(data) {
  const part = [];
  for (let i = 0; i < data.length; i++) part.push(data[i]);
  return part;
}
const copy = clone([4, 5]);
copy.push(7);
console.log(copy[2]);";
    let expected = translator.to_meta(input, "javascript").unwrap();
    for target in ["bash", "matlab", "gml", "fortran"] {
        let output = translator
            .translate(input, "javascript", target, Mode::default())
            .unwrap();
        if target == "bash" {
            let scalar = output.replace(r#"copy=("${REPLY[@]}")"#, "copy=$REPLY");
            assert!(
                translator
                    .to_meta(&scalar, target)
                    .unwrap_err()
                    .to_string()
                    .contains("Expected Bash array binding")
            );
        }
        assert_eq!(
            meaning_difference(&expected, &translator.to_meta(&output, target).unwrap()),
            None,
            "{target}"
        );
    }
}

#[test]
fn recovers_machine_buffers_only_if_capacity_and_ownership_are_intact() {
    use universal_translator::meta::ontology::terms_of;
    let translator = Translator::new();
    let source = "let utsize1=2; let a=[7]; while (utsize1 < 24) { if(utsize1>3) a.push(utsize1); utsize1+=1; } console.log(a.length); console.log(a[1]);";
    let text = translator
        .translate(source, "javascript", "wat", Mode::default())
        .unwrap();
    assert!(text.contains("$utsize2"));
    let changed = text.replace("i64.const 2\n    i64.mul", "i64.const 0\n    i64.mul");
    assert_ne!(text, changed);
    assert!(terms_of(&translator.to_meta(&text, "wat").unwrap()).contains("array-growth"));
    assert!(!terms_of(&translator.to_meta(&changed, "wat").unwrap()).contains("array-growth"));
    for inserted in ["const other = a;", "a=[5];"] {
        let alias = source.replace("while", &format!("{inserted} while"));
        assert!(
            translator
                .translate(&alias, "javascript", "wat", Mode::default())
                .unwrap_err()
                .to_string()
                .contains("array-growth")
        );
    }
}

#[test]
fn matlab_text_cell_vectors_use_one_based_cell_writes() {
    use universal_translator::translator::meaning_difference;
    let t = Translator::new();
    for (initial, written) in [
        (r#"["short", "longer"]"#, "{'short', 'longer'}"),
        (r#"new Array(2).fill("blank")"#, "repmat({'blank'}, 1, 2)"),
    ] {
        let source =
            format!(r#"const labels = {initial}; labels[1] = "β"; console.log(labels[1]);"#);
        let meta = t.to_meta(&source, "javascript").unwrap();
        let code = t
            .from_meta(&meta, "matlab", Some("javascript"), Mode::default())
            .unwrap();
        assert!(code.contains(written), "{code}");
        assert!(code.contains("labels{2} = 'β';"), "{code}");
        assert_eq!(
            meaning_difference(&meta, &t.to_meta(&code, "matlab").unwrap()),
            None
        );
    }
}

#[test]
fn matlab_appends_keep_text_in_cells_and_reals_in_numeric_vectors() {
    use universal_translator::translator::meaning_difference;
    let t = Translator::new();
    for (item, store) in [
        (r#""word""#, "data{numel(data) + 1} = 'word';"),
        ("1.5", "data(numel(data) + 1) = 1.5;"),
    ] {
        let source = format!("const data = [{item}]; data.push({item}); console.log(data[1]);");
        let meta = t.to_meta(&source, "javascript").unwrap();
        let code = t
            .from_meta(&meta, "matlab", Some("javascript"), Mode::default())
            .unwrap();
        assert!(code.contains(store), "{code}");
        assert_eq!(
            meaning_difference(&meta, &t.to_meta(&code, "matlab").unwrap()),
            None
        );
    }
    for cells in ["{'a', 3}", "{{'nested'}}", "{'a'; 'b'}"] {
        assert!(t.to_meta(&format!("a = {cells};"), "matlab").is_err());
    }
}

#[test]
fn reads_matlab_array_parameters_from_literal_and_named_arguments() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r"1;
function result = sample(values)
  result = values(1) + numel(values);
  return;
end
data = [3, 4];
fprintf('%d\n', sample(data));
fprintf('%d\n', sample([5, 6]));
";
    let expected = "function sample(values) { return values[0] + values.length; }
const data = [3, 4];
console.log(sample(data));
console.log(sample([5, 6]));";
    let actual = translator.to_meta(source, "matlab").unwrap();
    let expected = translator.to_meta(expected, "javascript").unwrap();
    assert_eq!(meaning_difference(&actual, &expected), None);
}

#[test]
fn kotlin_preserves_string_array_initializers() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"const labels = new Array(3).fill("ready"); console.log(labels[1]);"#;
    let written = translator
        .translate(source, "javascript", "kotlin", Mode::default())
        .unwrap();
    assert!(
        written.contains(r#"Array<String>(3) { "ready" }"#),
        "{written}"
    );
    assert_eq!(
        meaning_difference(
            &translator.to_meta(source, "javascript").unwrap(),
            &translator.to_meta(&written, "kotlin").unwrap()
        ),
        None
    );
    for value in ["it", "1", "next()"] {
        let bad = format!("val labels = Array<String>(3) {{ {value} }}");
        assert!(translator.to_meta(&bad, "kotlin").is_err(), "{bad}");
    }
}

#[test]
fn fortran_local_appends_keep_each_text_length_and_integer_expression() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    for (source, append) in [
        (
            r#"const words = ["a  "]; let next = "longer"; if (next.length > 0) { words.push(next); } console.log(words[1]);"#,
            "call ut_append_text(words, next)",
        ),
        (
            "const data = new Array(0).fill(0); let divisor = 3; if (divisor > 0) { data.push(7 % divisor); } console.log(data.length);",
            "data = [integer(8) :: data, mod(7_8, divisor)]",
        ),
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let written = translator
            .translate(source, "javascript", "fortran", Mode::default())
            .unwrap();
        assert!(written.contains(append), "{written}");
        let read = translator.to_meta(&written, "fortran").unwrap();
        assert_eq!(meaning_difference(&meta, &read), None, "{written}");
        let invalid = if append.starts_with("call") {
            written.replace(append, "other = [ut_key :: words, ut_key(next)]")
        } else {
            written.replace(append, &append.replacen("data", "other", 1))
        };
        let error = translator.to_meta(&invalid, "fortran").unwrap_err();
        assert!(error.to_string().contains("owned local array"), "{error}");
    }
}

#[test]
fn trims_spare_machine_storage_at_returns_and_byte_writes() {
    use universal_translator::{meta::ontology::terms_of, translator::meaning_difference};
    let source = r#"import { writeFileBytes } from "./common-library.mjs";
function build(n) {
  const bytes = [];
  bytes.push(n);
  bytes.push(n+1);
  return bytes;
}
const out = build(4);
out.push(out[0]);
out[1] = 8;
writeFileBytes("file", out);"#;
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    for target in ["wat", "nasm", "gas", "arm64", "cil", "jvm", "llvm"] {
        let output = t
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap();
        assert_eq!(
            meaning_difference(&meta, &t.to_meta(&output, target).unwrap()),
            None,
            "{target}"
        );
    }
    let text = t
        .from_meta(&meta, "wat", Some("javascript"), Mode::default())
        .unwrap();
    let changed = text.replace("i64.load\n    i64.ge_s", "i64.load\n    i64.gt_s");
    assert_ne!(changed, text);
    assert!(!terms_of(&t.to_meta(&changed, "wat").unwrap()).contains("array-growth"));
    let alias = "function borrow(a) { return a; } const orig=[1]; const out=borrow(orig); out.push(2); console.log(orig.length);";
    let shared = "function make() { const a=[1]; return a; } const out=make(); const copy=out; out.push(2); console.log(copy.length);";
    // Borrowed results stay untyped. An owned result can still escape before a push.
    for (input, reason) in [(alias, "unknown-member"), (shared, "array-growth")] {
        let error = t
            .translate(input, "javascript", "wat", Mode::default())
            .unwrap_err()
            .to_string();
        assert!(
            error.contains(reason) && error.contains("out.push"),
            "{error}"
        );
    }
}

#[test]
fn initializes_spare_text_slots_with_valid_machine_handles() {
    use universal_translator::translator::meaning_difference;
    let source = r#"import { readLine } from "./common-library.mjs";
const words = [""];
words.push("β");
words.push(readLine());
console.log(words[1]);
console.log(words[2]);"#;
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    for target in ["wat", "nasm", "gas", "arm64", "cil", "jvm", "llvm"] {
        let output = t
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap();
        if target == "wat" {
            assert_eq!(
                output
                    .matches("call $ut.text_value\n    call $new_array")
                    .count(),
                3
            );
        }
        assert_eq!(
            meaning_difference(&meta, &t.to_meta(&output, target).unwrap()),
            None,
            "{target}"
        );
    }
}

#[test]
fn reads_the_current_lean_or_bash_array_while_computing_the_next_appended_value() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = "const a = [1, 1]; for (let i = 1; i < 4; i++) { a.push(a[i-1] + a[i]); a.push(a[i]); } console.log(a[4]);";
    let expected = translator.to_meta(source, "javascript").unwrap();
    for (target, append) in [("lean", "Array.push"), ("bash", "a+=(")] {
        let written = translator
            .from_meta(&expected, target, Some("javascript"), Mode::default())
            .unwrap();
        assert!(written.contains(append));
        let read = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&expected, &read), None, "{target}");
    }
}
