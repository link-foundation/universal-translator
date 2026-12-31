//! JavaScript and TypeScript functions without the `function` keyword:
//! arrow functions assigned to a constant and the static methods of a class.
//! The JavaScript twin is js/tests/arrow-functions.test.js.

use std::{fs, path::Path};
use universal_translator::{
    Mode, Options, Translator, check_equivalence, meta::meaning_difference,
};

fn translate(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate(source, from, to, Mode::default())
        .unwrap()
}

#[test]
fn unwrap_fallible_kova_receiver_before_the_method_call() {
    let source = r#"import { mapCreate, mapSet, mapSize } from '../../common-library/common-library.mjs';
function make() {
  console.log(7);
  const m = mapCreate();
  mapSet(m, "x", 1);
  return m;
}
function size(m) {
  console.log(8);
  return mapSize(m);
}
console.log(mapSize(make()));
console.log(size(make()));"#;
    let code = translate(source, "javascript", "kova");
    assert!(code.contains("(try make(io)).ut_collection_map_size()"));
    assert!(code.contains("try (try make(io)).size(io)"));
    let t = Translator::new();
    assert_eq!(
        meaning_difference(
            &t.to_meta(source, "javascript").unwrap(),
            &t.to_meta(&code, "kova").unwrap()
        ),
        None
    );
}

#[test]
fn dart_conditions_are_not_block_parameters() {
    let source = "let n = 0; while (n < 2) { if (n === 1) { console.log(n); } else { console.log(0); } n++; }";
    let t = Translator::new();
    let dart = translate(source, "javascript", "dart");
    assert_eq!(
        meaning_difference(
            &t.to_meta(source, "javascript").unwrap(),
            &t.to_meta(&dart, "dart").unwrap()
        ),
        None,
        "{dart}"
    );
}

#[test]
fn reads_expression_and_block_bodies_with_or_without_parentheses() {
    let source = "const add = (a, b) => a + b;\nconst twice = n => {\n  return n * 2;\n};\nconsole.log(add(2, twice(3)));\n";
    assert_eq!(
        translate(source, "javascript", "python"),
        "def add(a, b):\n    return a + b\ndef twice(n):\n    return n * 2\nprint(add(2, twice(3)))\n"
    );
}

#[test]
fn keeps_the_typescript_parameter_and_return_types() {
    let source = "const add = (a: number, b: number): number => a + b;\nconsole.log(add(2, 3));\n";
    assert_eq!(
        translate(source, "typescript", "rust"),
        "fn add(a: i64, b: i64) -> i64 {\n    return a + b;\n}\n\nfn main() {\n    println!(\"{}\", add(2, 3));\n}\n"
    );
}

#[test]
fn leaves_a_constant_that_holds_a_value_a_variable() {
    assert_eq!(
        translate("const total = (2 + 3);\n", "javascript", "python"),
        "total = 2 + 3\n"
    );
}

#[test]
fn reads_a_javascript_class_of_static_methods_as_functions() {
    let source = "class Program {\n  static square(n) {\n    return n * n;\n  }\n}\nconsole.log(Program.square(3));\n";
    assert_eq!(
        translate(source, "javascript", "python"),
        "def square(n):\n    return n * n\nprint(square(3))\n"
    );
}

#[test]
fn calls_a_function_of_the_program_by_its_own_name() {
    let source = "public class Program {\n    static int square(int n) {\n        return n * n;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(Program.square(3));\n    }\n}\n";
    assert!(translate(source, "java", "csharp").contains("System.Console.WriteLine(Square(3));"));
}

#[test]
fn omits_empty_fortran_environments_and_reads_earlier_c_closure_headers() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/callables/higher-order-functions.js");
    let meta = translator.to_meta(source, "javascript").unwrap();
    let code = translate(source, "javascript", "fortran");
    assert!(code.contains("ut_fn_eval0(ut_fn_arg)"));
    assert!(!code.contains("ut_fn_eval0(ut_fn_env,"));
    assert_eq!(
        meaning_difference(&meta, &translator.to_meta(&code, "fortran").unwrap()),
        None
    );
    for target in ["c", "objc"] {
        let output = translate(source, "javascript", target);
        let earlier = output.replace("#ifdef __GNUC__\n__attribute__((unused))\n#endif\n", "");
        assert_ne!(earlier, output);
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&earlier, target).unwrap()),
            None
        );
    }
}

#[test]
fn reads_callable_examples_back_in_each_supported_callable_reader() {
    let translator = Translator::new();
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs/callables");
    for entry in fs::read_dir(folder).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().and_then(|value| value.to_str()) != Some("js") {
            continue;
        }
        let source = fs::read_to_string(&path).unwrap();
        let meta = translator.to_meta(&source, "javascript").unwrap();
        for language in [
            "javascript",
            "typescript",
            "python",
            "go",
            "rust",
            "perl",
            "php",
            "ruby",
            "java",
            "cpp",
            "d",
            "nim",
            "vb",
            "swift",
            "swift@1",
            "csharp",
            "csharp@5",
            "kotlin",
            "scala",
            "scala@2.9",
            "groovy",
            "dart",
            "objc",
            "fortran",
            "gml",
            "bash",
            "elixir",
            "blood",
            "kova",
            "crystal",
            "rattle",
            "wat",
            "llvm",
            "gas",
            "nasm",
            "arm64",
            "jvm",
            "cil",
        ] {
            let translated = translator
                .from_meta(&meta, language, Some("javascript"), Mode::default())
                .unwrap();
            let reread = translator
                .to_meta(&translated, language)
                .unwrap_or_else(|error| panic!("{} -> {language}: {error}", path.display()));
            assert_eq!(
                meaning_difference(&meta, &reread),
                None,
                "{} -> {language}",
                path.display()
            );
        }
    }
}

#[test]
fn rattle_passes_collection_handles_by_value_and_rust_borrows_maps() {
    let source = include_str!("../../examples/programs/callables/function-composition.js");
    let code = translate(source, "javascript", "rattle");
    assert!(code.contains(r#"ut_collection_map_get(ut_fn_env, "tag")"#));
    assert!(code.contains(r#"ut_collection_map_set(ut_fn_env, "0", ut_fn_slot0)"#));
    let maps = r#"import { mapCreate, mapSet, mapGet } from '../../common-library/common-library.mjs';
const m = mapCreate();
mapSet(m, "a", 1);
console.log(mapGet(m, "a"));"#;
    let code = translate(maps, "javascript", "rust");
    assert!(code.contains(r#"map_set(&mut m, "a", 1)"#));
    assert!(code.contains(r#"map_get(&m, "a")"#));
}

#[test]
fn keeps_nested_callable_slots_separate_from_scalar_captures() {
    let source = include_str!("../../examples/programs/callables/function-composition.js");
    for target in ["blood", "kova", "crystal"] {
        let code = translate(source, "javascript", target);
        if target == "kova" {
            assert!(code.contains(r#"ut_fn_env.ut_collection_map_get_map("1")"#));
            assert!(code.contains(r#"ut_fn_env->ut_collection_map_set_map("0", ut_fn_slot0)"#));
            assert!(code.contains("fn (outer: UtCollection).compose(inner: UtCollection)"));
            continue;
        }
        assert!(code.contains(r#"ut_collection_map_get_map(ut_fn_env, "1")"#));
        if target != "crystal" {
            assert!(code.contains(r#"ut_collection_map_set_map(mut ut_fn_env, "0", ut_fn_slot0)"#));
            assert!(code.contains("compose(outer: UtCollection, inner: UtCollection)"));
        }
    }
}

#[test]
fn records_nested_signatures_captures_and_support_reasons() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/callables/function-composition.js");
    let meta = translator.to_meta(source, "javascript").unwrap();
    let compose = meta
        .nodes("functions")
        .into_iter()
        .find(|item| item.str("name") == Some("compose"))
        .unwrap();
    let signature = Some("function<integer;integer>");
    assert_eq!(compose.str("returnType"), signature);
    assert!(
        compose
            .nodes("parameters")
            .iter()
            .all(|item| item.str("type") == signature)
    );
    let closure = compose.node("body").unwrap().nodes("statements")[0]
        .node("value")
        .unwrap();
    assert_eq!(closure.texts("captures"), ["inner", "outer"]);
    let code = translate(source, "javascript", "c");
    assert_eq!(
        meaning_difference(&meta, &translator.to_meta(&code, "c").unwrap()),
        None
    );
    for (needle, change) in [
        ("fn->eval(fn, x)", "fn->eval(fn, x+1)"),
        ("ut_fn_env, 1)", "ut_fn_env, 2)"),
        ("ut_fn_env, 1)", "ut_fn_env, 0)"),
        ("ut_fn_eval0, 2, inner", "ut_fn_eval0, 1, inner"),
        ("ut_fn_eval0, 2, inner", "ut_fn_eval1, 2, inner"),
    ] {
        assert!(code.contains(needle));
        assert!(
            translator
                .to_meta(&code.replacen(needle, change, 1), "c")
                .unwrap_err()
                .to_string()
                .contains("Invalid C closure")
        );
    }
    for target in ["pascal", "ada", "zig"] {
        let written = translate(source, "javascript", target);
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&written, target).unwrap()),
            None
        );
        for (needle, change) in [
            ("ut_fn_env, 1)", "ut_fn_env, 2)"),
            ("ut_fn_env, 1)", "ut_fn_env, 0)"),
            ("Inner, ut_fn_cons", "Inner(1), ut_fn_cons"),
            ("Inner, ut_fn_cons", "value, ut_fn_cons"),
            ("ut_fn_nil))", "outer))"),
            ("ut_fn_node", "other_node"),
        ] {
            let needle = if target == "zig" {
                needle.replace("Inner", "inner")
            } else {
                needle.to_owned()
            };
            assert!(written.contains(&needle));
            assert!(
                translator
                    .to_meta(&written.replacen(&needle, change, 1), target)
                    .unwrap_err()
                    .to_string()
                    .contains("closure")
            );
        }
    }
    let declines = translator
        .unsupported_concepts(
            "function make(n){return ()=>n;} const f=make(1); console.log(f());",
            "javascript",
            "fortran",
            Options::default(),
        )
        .unwrap();
    assert_eq!(declines[0].0, "function-value");
    let wat = translate(source, "javascript", "wat");
    for (needle, change) in [
        ("i64.const 0\n    i64.ne", "i64.const 1\n    i64.ne"),
        ("local.get $ut_fn_slot1", "local.get $ut_fn_slot0"),
        ("call $square", "call $add_one"),
    ] {
        assert!(wat.contains(needle));
        assert!(
            translator
                .to_meta(&wat.replacen(needle, change, 1), "wat")
                .unwrap_err()
                .to_string()
                .contains("machine closure")
        );
    }
}

#[test]
fn rejects_delayed_expressions_and_parameter_capture_in_c() {
    let source = "function inc(x){return x+1;} function offset(n){return (v)=>inc(v)+n;} const foo=offset(3); console.log(foo(10));";
    let code = translate(source, "javascript", "c");
    assert!(code.contains("ut_fn_box(n)"));
    let translator = Translator::new();
    for value in ["inc(n)", "v"] {
        let altered = code.replacen("ut_fn_box(n)", &format!("ut_fn_box({value})"), 1);
        assert!(
            translator
                .to_meta(&altered, "c")
                .unwrap_err()
                .to_string()
                .contains("Invalid C closure")
        );
    }
}

#[test]
fn restores_immutable_captures_and_refuses_shared_mutable_state() {
    let t = Translator::new();
    for source in [
        "function offset(n){return (v)=>n+v;} const foo=offset(3); console.log(foo(10));",
        "function offset(n){return (v)=>n+v;} const foo=offset(4000000000); console.log(foo(10));",
        "function same(f,a) { return x=>f(x)+a; } function inc(x){return x+1;} const fn=same(inc,7);console.log(fn(3));",
    ] {
        let meta = t.to_meta(source, "javascript").unwrap();
        for target in ["c", "ada", "pascal", "zig"] {
            let code = translate(source, "javascript", target);
            let id = if source.starts_with("function same") {
                "a"
            } else {
                "n"
            };
            let boxed = match target {
                "ada" => format!("ut_fn_box ({})", id.to_uppercase()),
                "pascal" => format!("ut_fn_box({})", id.to_uppercase()),
                _ => format!("ut_fn_box({id})"),
            };
            assert!(code.contains(&boxed));
            assert_eq!(
                meaning_difference(
                    &meta,
                    &t.to_meta(&code.replace('\n', "\r\n"), target).unwrap()
                ),
                None
            );
        }
    }
    for source in [
        "function broken(n){const f=(v)=>v+n;n=9;return f;} const g=broken(4);console.log(g(9));",
        "function offset(utFnEnv){return (v)=>utFnEnv+v;} const g=offset(4);console.log(g(9));",
    ] {
        for target in ["c", "ada", "pascal", "zig"] {
            let written = t.translate(source, "javascript", target, Mode::default());
            if target == "pascal" && source.contains("utFnEnv") {
                assert!(written.unwrap().contains("ut_fn_box(UtFnEnv)"));
            } else {
                assert!(written.unwrap_err().to_string().contains("function-value"));
            }
        }
    }
}

#[test]
fn keeps_printed_closure_markers_as_text() {
    let translator = Translator::new();
    for (target, marker) in [
        ("zig", "// Immutable unary integer closures."),
        ("ada", "    -- Immutable unary integer closures."),
        ("pascal", "{ Immutable unary integer closures. }"),
    ] {
        let source = format!("console.log(\"{marker}\");");
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let written = translate(&source, "javascript", target);
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&written, target).unwrap()),
            None
        );
    }
}

#[test]
fn keeps_function_values_distinct_from_lazy_c_choices() {
    let translator = Translator::new();
    let choice = "const n = 2; const r = n < 0 ? 8 % (n - 2) : n;";
    let source = format!("{choice} console.log(r);");
    let meta = translator.to_meta(&source, "typescript").unwrap();
    for target in ["c", "objc"] {
        let written = translate(&source, "typescript", target);
        assert!(written.contains("(n < 0 ? 8 % (n - 2) : n)"));
        let back = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
        for mixed in [
            format!("{choice} const f = () => n; console.log(f());"),
            format!("function foo(f: (a: number) => number) {{ return 1; }} {source}"),
        ] {
            let declines = translator
                .unsupported_concepts(&mixed, "typescript", target, Options::default())
                .unwrap();
            assert_eq!(declines[0].0, "function-value", "{target}");
        }
    }
}

#[test]
fn reads_classic_function_expressions_and_types_reassignable_callables() {
    let translator = Translator::new();
    let source = "function add(n) { return n + 1; }\n\
                  let action = add;\n\
                  action = function (n) { return n * 2; };\n\
                  console.log(action(9));";
    let meta = translator.to_meta(source, "javascript").unwrap();
    let es5 = translate(source, "javascript", "javascript@es5");
    let reread = translator.to_meta(&es5, "javascript").unwrap();
    assert_eq!(meaning_difference(&meta, &reread), None);
    assert!(
        translate(source, "javascript", "rust")
            .contains("let mut action: std::rc::Rc<dyn Fn(i64) -> i64>")
    );
    assert!(translate(source, "javascript", "matlab").contains("action = @(n) n * 2;"));
}

#[test]
fn writes_procedures_as_callbacks_and_invokes_an_inline_lambda() {
    let source = "function show(n) { console.log(n); }\n\
                  function apply(callback) { callback(5); }\n\
                  apply(n => show(n));\n\
                  console.log((n => n + 1)(6));";
    assert!(translate(source, "javascript", "go").contains("func(n int) {\n\t\tshow(n)"));
    assert!(translate(source, "javascript", "csharp").contains("((System.Func<int, int>)"));
}

#[test]
fn java_keeps_closure_factories_and_argument_initialization_together() {
    let source = concat!(
        include_str!("../../examples/programs/callables/closures-value-capture.js"),
        "\n",
        include_str!("../../examples/programs/command-line-arguments.js"),
    );
    let program = translate(source, "javascript", "java");
    for declaration in [
        "CommonLibrary.setProcessArguments(",
        "private interface Callable$0 ",
        "private static Callable$0 closure$0(",
    ] {
        assert_eq!(program.matches(declaration).count(), 1, "{program}");
    }
}

#[test]
fn reads_nested_callback_invocations() {
    let source = "function square(n) { return n * n; }
function twice(f, x) { return f(f(x)); }
console.log(twice(square, 3));";
    let translator = Translator::new();
    let meta = translator.to_meta(source, "javascript").unwrap();
    for language in [
        "go",
        "rust",
        "c",
        "java",
        "perl",
        "ruby",
        "php",
        "ada",
        "pascal",
        "zig",
        "nim",
        "vb",
        "swift",
        "swift@1",
        "csharp",
        "csharp@5",
        "kotlin",
        "scala",
        "scala@2.9",
        "groovy",
        "dart",
    ] {
        let code = translate(source, "javascript", language);
        let back = translator.to_meta(&code, language).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{language}");
        assert_eq!(
            back.nodes("functions")[1].nodes("parameters")[0].str("type"),
            Some("function<integer;integer>"),
            "{language}"
        );
    }
}

#[test]
fn propagates_array_elements_through_forwarding_calls_to_callbacks() {
    let translator = Translator::new();
    for (array, kind) in [
        ("[1.0, 3.5]", "real"),
        ("[2.0 * 0.5, 3.5]", "real"),
        ("new Array(2).fill(0.5)", "real"),
        ("[1, 2]", "integer"),
    ] {
        let source = format!(
            "function square(x) {{ return x * x; }}
function evaluate(f, x) {{ return f(x); }}
function run(values) {{ return evaluate(square, values[0]); }}
const values = {array}; console.log(run(values));"
        );
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let functions = meta.nodes("functions");
        assert_eq!(functions[0].nodes("parameters")[0].str("type"), Some(kind));
        let callback = format!("function<{kind};{kind}>");
        assert_eq!(
            functions[1].nodes("parameters")[0].str("type"),
            Some(callback.as_str())
        );
        for target in ["go", "rust", "python", "nim"] {
            let code = translate(&source, "javascript", target);
            let back = translator.to_meta(&code, target).unwrap();
            assert_eq!(meaning_difference(&meta, &back), None, "{target}");
        }
    }
}

#[test]
fn infers_real_parameters_at_indirect_calls_and_keeps_callback_types_distinct() {
    let translator = Translator::new();
    let source = "function utCallback0(n) { return n > 0.25; }
function half(n) { return n / 2.0; }
function testBoth(predicate, second, scale, x) { return predicate(x) && second(scale(x)); }
if (testBoth(utCallback0, utCallback0, half, 1.5)) { console.log(17); }";
    let meta = translator.to_meta(source, "javascript").unwrap();
    for function in &meta.nodes("functions")[..2] {
        assert_eq!(function.nodes("parameters")[0].str("type"), Some("real"));
    }
    for target in ["pascal", "ada", "go", "rust", "c", "nim", "zig"] {
        let code = translate(source, "javascript", target);
        if target == "pascal" {
            assert!(code.contains("type UtCallback0_ = function"));
            assert_eq!(code.matches("type UtCallback").count(), 2);
        }
        let back = translator.to_meta(&code, target).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
    }
}

#[test]
fn scalar_callback_boundaries() {
    let translator = Translator::new();
    for source in [
        "function show(n) { console.log(n); } function apply(f) { f(42); } apply(show);",
        "function constant() { return 7; } function apply(f) { return f(); } console.log(apply(constant));",
        "function add(x, y) { return x + y; } function combine(f, x, y) { return f(x, y); } console.log(combine(add, 8, 7));",
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        for language in [
            "go",
            "rust",
            "cpp",
            "c",
            "java",
            "perl",
            "ruby",
            "php",
            "ada",
            "pascal",
            "zig",
            "nim",
            "vb",
            "swift",
            "swift@1",
            "csharp",
            "csharp@5",
            "kotlin",
            "scala",
            "scala@2.9",
            "groovy",
            "dart",
        ] {
            let code = translate(source, "javascript", language);
            let back = translator.to_meta(&code, language).unwrap();
            assert_eq!(meaning_difference(&meta, &back), None, "{language}");
        }
    }
    let stored = translator.to_meta("fn square(n: i64) -> i64 { return n * n; } fn main() { let saved = std::rc::Rc::new(square); }","rust").unwrap();
    assert_eq!(
        stored.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap()
            .str("callee"),
        Some("std::rc::Rc::new")
    );
    let source =
        "function square(n) { return n * n; } const saved = square; console.log(saved(3));";
    assert!(
        translator
            .translate(source, "javascript", "c", Mode::default())
            .is_err()
    );
}

#[test]
fn checks_d_forwarding_delegates() {
    let translator = Translator::new();
    let source = "function add(x, y) { return x + y; } function combine(f, x, y) { return f(x, y); } console.log(combine(add, 8, 7));";
    let code = translate(source, "javascript", "d");
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&code, "d").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None);
    for (needle, bad) in [
        ("return .add", ".add"),
        ("return .add", "return .other"),
        ("arg0, arg1", "arg1, arg0"),
        ("long arg0", "double arg0"),
        ("long arg1", "long arg0"),
    ] {
        assert!(code.contains(needle));
        assert!(translator.to_meta(&code.replace(needle, bad), "d").is_err());
    }
}

#[test]
fn calls_returned_closures_through_call_user_func_on_php_5() {
    let translator = Translator::new();
    for (source, expected) in [
        (
            "function make(x) { return y => x + y; } console.log(make(1)(2));",
            "make(1), 2",
        ),
        (
            "function make(x) { return () => x; } console.log(make(1)());",
            "make(1)",
        ),
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let code = translate(source, "javascript", "php@5");
        assert!(
            code.contains(&format!("call_user_func({expected})")),
            "{code}"
        );
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&code, "php@5").unwrap()),
            None
        );
        assert!(translate(source, "javascript", "php").contains("make(1)("));
    }
    let text = translator
        .to_meta(r#"<?php echo call_user_func("label", 2);"#, "php")
        .unwrap();
    assert!(
        text.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap()
            .is("Call")
    );
}

#[test]
fn distinguishes_plain_php_strings_and_checks_java_forwarding() {
    let translator = Translator::new();
    let source = r#"<?php function square($x) { return $x * $x; } function show($label) { return $label; } echo show("square");"#;
    let meta = translator.to_meta(source, "php").unwrap();
    assert!(
        meta.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap()
            .nodes("arguments")[0]
            .is("Text")
    );
    let source = "function add(x, y) { return x + y; } function combine(f, x, y) { return f(x, y); } console.log(combine(add, 8, 7));";
    let code = translate(source, "javascript", "java");
    let call = "Main.add(arg0, arg1)";
    assert!(code.contains(call));
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&code, "java").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None);
    for bad in [
        "Other.add(arg0, arg1)",
        "Main.add(arg1, arg0)",
        "Main.add(arg0, arg0)",
        "Main.other(arg0, arg1)",
    ] {
        assert!(
            translator
                .to_meta(&code.replace(call, bad), "java")
                .is_err()
        );
    }
}

#[test]
fn rejects_altered_rust_callback_initializers() {
    let source = fs::read_to_string(
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("examples/programs/callables/function-composition.js"),
    )
    .unwrap();
    let code = translate(&source, "javascript", "rust");
    let binding = "let inner = inner.clone();";
    assert!(code.contains(binding));
    for bad in [
        "let inner = outer.clone();",
        "let inner = inner.reset();",
        "let inner = inner.clone(); side_effect();",
    ] {
        assert!(
            Translator::new()
                .to_meta(&code.replace(binding, bad), "rust")
                .is_err()
        );
    }
}

#[test]
fn checks_php_closure_captures_and_keeps_mixed_uses_as_text() {
    let translator = Translator::new();
    let source = r#"<?php function square($x) { return $x * $x; } function apply($f) { return $f(3); } $label = "square"; echo $label; echo apply($label);"#;
    let meta = translator.to_meta(source, "php").unwrap();
    assert!(
        meta.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap()
            .is("Text")
    );
    let source = "<?php function adder($x) { return function ($n) use ($x) { return $x + $n; }; }";
    assert!(translator.to_meta(source, "php").is_ok());
    for bad in [
        "",
        "use ($y)",
        "use (&$x)",
        "use ($x, $x)",
        "use (x)",
        "use ($x, $n)",
    ] {
        assert!(
            translator
                .to_meta(&source.replace("use ($x)", bad), "php")
                .is_err(),
            "{bad}"
        );
    }
}

#[test]
fn leaves_unrelated_ruby_methods_intact() {
    let source = "f = ->(n) { n + 1 }\nputs f.call(3)\nputs object.call(4)\n";
    let meta = Translator::new().to_meta(source, "ruby").unwrap();
    let statements = meta.node("main").unwrap().nodes("statements");
    assert!(statements[1].node("value").unwrap().is("Invoke"));
    assert!(statements[2].node("value").unwrap().is("Call"));
}

#[test]
fn rejects_altered_java_closure_captures() {
    let source = include_str!("../../examples/programs/callables/function-composition.js");
    let code = translate(source, "javascript", "java");
    for (needle, replacement) in [
        ("closure$0(inner, outer)", "closure$0(outer, inner)"),
        ("closure$0(inner, outer)", "closure$0(inner)"),
        ("final Callable$0 inner", "final int inner"),
        ("final Callable$0 inner", "Callable$0 inner"),
        (
            "outer.invoke(inner.invoke(value))",
            "inner.invoke(inner.invoke(value))",
        ),
        ("new Callable$0() {\n", "new Callable$1() {\n"),
    ] {
        assert!(code.contains(needle));
        assert!(
            Translator::new()
                .to_meta(&code.replace(needle, replacement), "java")
                .is_err(),
            "{replacement}"
        );
    }
}

#[test]
fn rust_update_blocks_in_call_arguments_are_not_owned_closures() {
    let translator = Translator::new();
    let updates = translator
        .to_meta(
            r#"int value = 2; printf("%d\n", ++value); printf("%d\n", value--);"#,
            "objc",
        )
        .unwrap();
    let code = translator
        .from_meta(&updates, "rust", None, Mode::default())
        .unwrap();
    let recovered = translator.to_meta(&code, "rust").unwrap();
    assert!(meaning_difference(&updates, &recovered).is_none());
}

#[test]
fn distinguishes_visual_basic_delegate_parameters_from_unrelated_methods() {
    let source = "Module Program
Sub Run(f As System.Action)
  f.invoke()
  other.Invoke()
End Sub
End Module";
    let program = Translator::new().to_meta(source, "vb").unwrap();
    let body = program.nodes("functions")[0]
        .node("body")
        .unwrap()
        .nodes("statements");
    assert!(body[0].node("expression").unwrap().is("Invoke"));
    assert_eq!(
        body[1].node("expression").unwrap().str("callee"),
        Some("other.Invoke")
    );
}

#[test]
fn rejects_malformed_delegate_signatures() {
    let translator = Translator::new();
    for kind in [
        "System.Action",
        "System.Func(Of Long, )",
        "System.Func(Of Widget)",
    ] {
        let source = format!(
            "Module Program
Function One() As Long
  Return 1
End Function
Sub Main()
  Dim f = CType(AddressOf One, {kind})
End Sub
End Module"
        );
        assert!(translator.to_meta(&source, "vb").is_err());
    }
    assert!(
        translator
            .to_meta(
                "func call(_ f: @escaping (Int,) -> Int) -> Int { return f(1) }",
                "swift"
            )
            .is_err()
    );
}

#[test]
fn separates_ordinary_methods_and_application_types_from_callbacks() {
    let translator = Translator::new();
    let groovy = translator.to_meta("void run(groovy.lang.Closure f){ f.call(); other.call() }\nvoid ping(){println(\"ping\")}\nrun(this.&ping)", "groovy").unwrap();
    let body = groovy.nodes("functions")[0]
        .node("body")
        .unwrap()
        .nodes("statements");
    assert!(body[0].node("expression").unwrap().is("Invoke"));
    assert_eq!(
        body[1].node("expression").unwrap().str("callee"),
        Some("other.call")
    );
    let custom = translator
        .to_meta(
            "class Program { static int Apply(System.Func<int,Widget> f){return 0;} }",
            "csharp",
        )
        .unwrap();
    assert_eq!(
        custom.nodes("functions")[0].nodes("parameters")[0].str("type"),
        Some("source:System . Func < int , Widget >")
    );
    for (lang, text) in [
        ("kotlin", "fun call(f: (Int,) -> Int): Int { return f(1) }"),
        (
            "scala",
            "object Main { def call(f: (Long,) => Long): Long = { return f(1) }}",
        ),
    ] {
        assert!(translator.to_meta(text, lang).is_err());
    }
}

#[test]
fn reads_parameterless_ada_functions_as_calls_and_respects_shadowing() {
    let translator = Translator::new();
    let declaration = "function value() { return 73; }";
    for body in [
        "console.log(value());",
        "function echo(value) { return value; } console.log(echo(value()));",
    ] {
        let source = format!("{declaration} {body}");
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let ada = translate(&source, "javascript", "ada");
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&ada, "ada").unwrap()),
            None
        );
    }
    let source = format!("{declaration} const f = value; console.log(f());");
    let callback = translator.to_meta(&source, "javascript").unwrap();
    assert!(
        callback.node("main").unwrap().nodes("statements")[0]
            .node("value")
            .unwrap()
            .is("FunctionReference")
    );
}

#[test]
fn threads_independent_state_and_rejects_escaping_handles() {
    let t = Translator::new();
    let source = r#"function seed(period) {return [0.0, 0.0];}
function step(memory, value) {return [memory[0] + value, memory[1] + 1.0];}
function build(period) {
  let memory = seed(period);
  return (value) => {
    memory = step(memory, value);
    return memory[0];
  };
}
const stream = build(3);
const other = build(1);
const next = stream(2.5);
const middle = other(1.0);
const last = stream(3.25);
console.log(next); console.log(middle); console.log(last);"#;
    let flat = r#"function seed(period) {return [0.0, 0.0];}
function step(memory, value) {return [memory[0] + value, memory[1] + 1.0];}
function build(period) {return seed(period);}
let stream = build(3);
let other = build(1);
stream = step(stream, 2.5);
const next = stream[0];
other = step(other, 1.0);
const middle = other[0];
stream = step(stream, 3.25);
const last = stream[0];
console.log(next); console.log(middle); console.log(last);"#;
    let meta = t.to_meta(source, "javascript").unwrap();
    assert_eq!(
        meaning_difference(&meta, &t.to_meta(flat, "javascript").unwrap()),
        None
    );
    let written = t
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    assert_eq!(
        meaning_difference(&meta, &t.to_meta(&written, "rust").unwrap()),
        None
    );
    for usage in [
        "const copy = stream;",
        "stream = other;",
        "const nested = other(stream(1.0));",
        "const plus = stream(2.0) + 1;",
        "const leak = build;",
    ] {
        let input = format!("{source}\n{usage}");
        let error = t.to_meta(&input, "javascript").unwrap_err();
        assert!(error.to_string().contains("stateful"), "{error}");
    }
}

#[test]
fn advances_independent_stateful_generators_once_and_checks_arity() {
    let t = Translator::new();
    let source = r#"function seed(start) {return [start, start];}
function step(memory) {return [memory[1], memory[1] + 1];}
function build(start) {
  let memory = seed(start);
  return () => {
    memory = step(memory);
    return memory[0];
  };
}
const first = build(1);
const second = build(7);
const x = first();
const y = second();
const z = first();
console.log(x); console.log(y); console.log(z);"#;
    let flat = r#"function seed(start) {return [start, start];}
function step(memory) {return [memory[1], memory[1] + 1];}
function build(start) {return seed(start);}
let first = build(1);
let second = build(7);
first = step(first);
const x = first[0];
second = step(second);
const y = second[0];
first = step(first);
const z = first[0];
console.log(x); console.log(y); console.log(z);"#;
    let meta = t.to_meta(source, "javascript").unwrap();
    assert_eq!(
        meaning_difference(&meta, &t.to_meta(flat, "javascript").unwrap()),
        None
    );
    for changed in [
        source.replace("first();", "first(8);"),
        source.replace("build(7);", "build();"),
    ] {
        let error = t.to_meta(&changed, "javascript").unwrap_err();
        assert!(error.to_string().contains("stateful"), "{error}");
    }
}

#[test]
fn stores_independent_captures_and_defers_the_helper_to_each_indexed_call() {
    let t = Translator::new();
    let source = r#"function increment(n) {return n + 1;}
function capture(value) {
  return () => increment(value);
}
const pending = [];
let i = 0;
while (i < 4) {
  pending.push(capture(i));
  i++;
}
console.log(pending[2]());
console.log(pending[0]());"#;
    let flat = r#"function increment(n) {return n + 1;}
function capture(value) {
  return increment(value);
}
const pending = [];
let i = 0;
while (i < 4) {
  pending.push(i);
  i++;
}
console.log(capture(pending[2]));
console.log(capture(pending[0]));"#;
    let meta = t.to_meta(source, "javascript").unwrap();
    assert_eq!(
        meaning_difference(&meta, &t.to_meta(flat, "javascript").unwrap()),
        None
    );
    for extra in [
        "const alias = pending;",
        "pending.push(1);",
        "const alias = capture;",
        "pending[1](2);",
        "pending.push(capture(pending));",
        "const alias = pending[0];",
        "if (false) { const pending = []; }",
        "const text = `${pending}`;",
    ] {
        let error = t
            .to_meta(&format!("{source}\n{extra}"), "javascript")
            .unwrap_err();
        assert!(error.to_string().contains("closure list"), "{error}");
    }
}

#[test]
fn packs_variadic_calls_and_preserves_a_spread_sequence() {
    for (language, header, body, spread) in [
        (
            "javascript",
            "function show(...items) {",
            "console.log(items[0]); }",
            "...data",
        ),
        (
            "python",
            "def show(*items):",
            "    print(items[0])",
            "*data",
        ),
    ] {
        let source = format!("{header}\n{body}\nshow(3, 5)\ndata = [8]\nshow({spread})\n");
        let result = translate(&source, language, "python");
        assert!(result.contains("show([3, 5])"));
        assert!(result.contains("show(data)"));
    }
}

#[test]
fn infers_homogeneous_variadic_arguments_before_emitting_typed_code() {
    for (args, kind) in [("\"hello\", \"world\"", "string"), ("1.5, 2.5", "float64")] {
        let source = format!("function show(...xs) {{ console.log(xs[0]); }}\nshow({args});");
        let result = translate(&source, "javascript", "go");
        assert!(
            result.contains(&format!("func show(xs []{kind})")),
            "{result}"
        );
    }
}

#[test]
fn rejects_mutable_escaping_or_mixed_variadic_bindings() {
    let t = Translator::new();
    for source in [
        "function show(...xs) { console.log(xs.length); }\nshow(\"x\", 3);",
        "function show(...xs) { console.log(xs.length); }\nshow(true);",
        "function show(...xs) { xs[0] = 4; }\nshow(3);",
        "function show(...xs) { return xs; }\nshow(3);",
        "function show(...xs) { console.log(xs.length); }\nconst f = show;\nf(3);",
        "function show(...xs) { console.log(xs[0]); }\nconst a = [1];\nshow(2, ...a);",
    ] {
        assert!(t.to_meta(source, "javascript").is_err(), "{source}");
    }
}

#[test]
fn binds_literal_keywords_by_name_even_without_defaults() {
    for (parameters, args) in [
        ("x, y, z", "z=4, x=1, y=2"),
        ("x, y=2, z=0", "z=4, x=1"),
        ("x, y=2, z=0", "1, z=4, y=2"),
    ] {
        let source =
            format!("def encode({parameters}): return (x*10+y)*10+z\nprint(encode({args}))");
        assert!(translate(&source, "python", "javascript").contains("encode(1, 2, 4)"));
    }
    let t = Translator::new();
    for args in [
        "x=1, x=4",
        "y=1, x=2, z=4",
        "y=1, 3",
        "y=first(), x=last()",
        "x=1",
    ] {
        let source = format!("def pick(x, y): return x\nprint(pick({args}))");
        assert!(t.to_meta(&source, "python").is_err(), "{source}");
    }
}

#[test]
fn binds_destructured_fields_in_signature_order_and_fills_only_absent_keys() {
    let definition = "function combine({left, right = 9}) {return left - right;}\n";
    let source = format!(
        "{definition}console.log(combine({{right: 0, left: 3}}));\nconsole.log(combine({{left: 5}}));"
    );
    let result = translate(&source, "javascript", "python");
    assert!(result.contains("combine(3, 0)"));
    assert!(result.contains("combine(5, 9)"));
    let t = Translator::new();
    for usage in [
        "combine({right: 4})",
        "combine({left: 1, left: 2})",
        "combine({right: first(), left: last()})",
        "combine({left: 1, extra: 4})",
        "const alias = combine",
    ] {
        let source = format!("{definition}{usage};");
        assert!(t.to_meta(&source, "javascript").is_err(), "{source}");
    }
}

#[test]
fn rejects_escaping_captured_or_incomplete_typed_records() {
    let definition = "struct Pair { x: i64, y: i64 }\nfn combine(p: Pair) -> i64";
    let invocation = r#"fn main() {println!("{}", combine(Pair {y: 2, x: 5}));}"#;
    let source = format!("{definition} {{return p.x - p.y;}}\n{invocation}");
    assert!(translate(&source, "rust", "python").contains("combine(5, 2)"));
    let t = Translator::new();
    for invalid in [
        source.replace("p.x", "p.z"),
        source.replace("return", "let alias = p; return"),
        source.replace("return", "let x = 1; return"),
        source.replace("y: 2, ", ""),
        source.replace("Pair {y", "Other {y"),
    ] {
        assert!(t.to_meta(&invalid, "rust").is_err(), "{invalid}");
    }
}

#[test]
fn reads_machine_callbacks_even_when_only_named_functions_are_passed() {
    let source =
        "function inc(x){return x+1;} function run(f,n){return f(n);} console.log(run(inc,4));";
    let translator = Translator::new();
    let meta = translator.to_meta(source, "javascript").unwrap();
    for target in ["wat", "llvm", "gas", "nasm", "arm64", "jvm", "cil"] {
        let code = translate(source, "javascript", target);
        assert_eq!(
            meaning_difference(&meta, &translator.to_meta(&code, target).unwrap()),
            None,
            "{target}"
        );
    }
}

#[test]
fn checks_callable_equivalents_in_matlab_r_lean_and_rocq() {
    let translator = Translator::new();
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs/callables");
    for entry in fs::read_dir(folder).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().and_then(|value| value.to_str()) != Some("js") {
            continue;
        }
        let source = fs::read_to_string(&path).unwrap();
        for target in ["matlab", "r", "lean", "rocq"] {
            let check = check_equivalence(
                &translator,
                (&source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap_or_else(|error| panic!("{} -> {target}: {error}", path.display()));
            assert!(
                check.equivalent,
                "{} -> {target}: {:?}",
                path.display(),
                check.differences
            );
        }
    }
}

// Mirrors js/tests/local-function-hoisting.test.js.
#[test]
fn binds_nested_declarations_before_forward_calls() {
    let source = "function sum(n) {
        const k = 3;
        return term(n) + term(n + 1);
        function term(x) { return k * x; }
    }";
    let t = Translator::new();
    for from in ["javascript", "typescript"] {
        let output = translate(source, from, "javascript");
        let declaration = output.find("const term").unwrap();
        assert!(output.find("const k").unwrap() < declaration);
        assert!(declaration < output.find("return term(n)").unwrap());
        assert_eq!(
            meaning_difference(
                &t.to_meta(source, from).unwrap(),
                &t.to_meta(&output, "javascript").unwrap()
            ),
            None,
            "{output}"
        );
    }
}

#[test]
fn initializes_dependencies_but_preserves_arrow_initialization_order() {
    let indirect = "function f(n){function first(x){return second(x);} return first(n);function second(x){return x*2;}}";
    let output = translate(indirect, "javascript", "javascript");
    assert!(output.find("const second").unwrap() < output.find("return first(n)").unwrap());
    let lexical = "function f(n){return twice(n); const twice = x => x*2;}";
    let output = translate(lexical, "javascript", "javascript");
    assert!(output.find("return twice(n)").unwrap() < output.find("const twice").unwrap());
}

#[test]
fn crystal_proc_references_and_typed_captures() {
    let source = "def twice(f, x)\n  return f.call(f.call(x))\nend\ndef inc(x)\n  return x + 1\nend\nadd = ->(x : Int64) { x + 2 }\nputs(twice(->inc(Int64), add.call(3)))\n";
    let result = translate(source, "crystal", "javascript");
    assert!(result.contains("f(f(x))"), "{result}");
    assert!(result.contains("twice(inc, add(3))"), "{result}");
    let t = Translator::new();
    for invalid in [
        source.replace("->inc(Int64)", "->inc"),
        source.replace("x : Int64", "x"),
    ] {
        assert!(t.to_meta(&invalid, "crystal").is_err());
    }
    assert!(translate("puts(other.call(1))\n", "crystal", "javascript").contains("other.call(1)"));
}

#[test]
fn reads_rattle_procedure_pointers_and_returned_move_closures() {
    let source = r#"fn ping() {
    println!("{}", "ping");
}
fn twice(n: i64) -> i64 {
    return n * 2;
}
fn apply(f: fn(), g: fn(i64) -> i64) -> i64 {
    f();
    return g(3);
}
fn compose(f: impl Fn(i64) -> i64, g: impl Fn(i64) -> i64) -> impl Fn(i64) -> i64 {
    return move |x| f(g(x));
}
fn main() {
    let both = compose(twice, twice);
    println!("{}", both(apply(ping, twice)));
}"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "rattle").unwrap();
    let params = meta.nodes("functions")[2].nodes("parameters");
    assert_eq!(params[0].str("type"), Some("function<;nothing>"));
    assert_eq!(params[1].str("type"), Some("function<integer;integer>"));
    let js = translate(source, "rattle", "javascript");
    assert!(js.contains("return (x) => f(g(x));"));
    assert!(js.contains("both(apply(ping, twice))"));
    let invalid = source.replace("fn(i64) -> i64", "fn(i64) ->");
    assert!(translator.to_meta(&invalid, "rattle").is_err());
}
