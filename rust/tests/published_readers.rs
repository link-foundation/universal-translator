//! Mirror of js/tests/published-readers.test.js.
use universal_translator::{Mode, Translator};

#[test]
fn unconditional_loops_keep_their_exits() {
    let translator = Translator::new();
    let go = "package main\nimport (\n\"fmt\"\n)\nfunc main(){for { fmt.Println(0xfe); break }}";
    let rust = "fn main(){loop { println!(\"{}\", 0xfe); break; }}";
    for (language, source) in [("go", go), ("rust", rust)] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "while True:\n    print(254)\n    break\n"
        );
    }
}

#[test]
fn grouped_go_imports_retain_each_path() {
    let program = Translator::new()
        .to_meta("import (\n\"fmt\"\n\"math\"\n)\n", "go")
        .unwrap();
    assert_eq!(
        program.texts("imports"),
        ["import \"fmt\"", "import \"math\""]
    );
}

#[test]
fn python_suite_ends_at_the_logical_newline() {
    let source = "if True: print(0xde); print(0xfe)\nelse: print(1)\nprint(2)";
    assert_eq!(
        Translator::new()
            .translate(source, "python", "javascript", Mode::default())
            .unwrap(),
        "if (true) {\n    console.log(222);\n    console.log(254);\n} else {\n    console.log(1);\n}\nconsole.log(2);\n"
    );
}

#[test]
fn unbraced_else_binds_to_the_nearest_javascript_if() {
    let source = "if (x) if (y) console.log(0xde); else console.log(0xfe);\nwhile (z) break;";
    assert_eq!(
        Translator::new()
            .translate(source, "javascript", "python", Mode::default())
            .unwrap(),
        "if x:\n    if y:\n        print(222)\n    else:\n        print(254)\nwhile z:\n    break\n"
    );
}

#[test]
fn rejects_invalid_statements_and_unsupported_values() {
    let translator = Translator::new();
    for (language, source) in [
        ("python", "if True: if True: print(1)"),
        ("go", "import (\"fmt\" \"os\")"),
        ("javascript", "if (a) let x = 1;"),
        ("javascript", "console.log(0x20000000000001);"),
        ("rust", "loop { break 42; }"),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}

#[test]
fn declaration_lists_keep_initializer_order() {
    let translator = Translator::new();
    for (language, source) in [
        ("javascript", "let x = 2,\n y = x + 1; console.log(y);"),
        (
            "typescript",
            "const x: number = 2, y: number = x + 1; console.log(y);",
        ),
    ] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "x = 2\ny = x + 1\nprint(y)\n"
        );
    }
    let source = "for (let i=0, stop=3; i<stop; i++) console.log(i);";
    assert_eq!(
        translator
            .translate(source, "javascript", "python", Mode::default())
            .unwrap(),
        "i = 0\nstop = 3\nwhile i < stop:\n    print(i)\n    i += 1\n"
    );
}

#[test]
fn declaration_lists_check_each_binding_and_reject_comma_expressions() {
    let translator = Translator::new();
    for source in [
        "const a=1, b=2; b=3;",
        "const a=1, b;",
        "let x=1, x=2;",
        "a=1, b=2;",
    ] {
        assert!(
            translator.to_meta(source, "javascript").is_err(),
            "{source}"
        );
    }
}

#[test]
fn only_complete_rust_extern_crate_declarations_become_imports() {
    let translator = Translator::new();
    assert_eq!(
        translator
            .to_meta("extern crate core;\n", "rust")
            .unwrap()
            .texts("imports"),
        ["extern crate core"]
    );
    assert!(translator.to_meta("extern crate core x;", "rust").is_err());
}

fn print_go(literal: &str) -> String {
    format!("package main\nimport \"fmt\"\nfunc main(){{ fmt.Println({literal}) }}")
}

#[test]
fn go_rune_literals_are_integer_scalars() {
    let translator = Translator::new();
    for (literal, code) in [
        ("'a'", 97),
        ("'🚀'", 128640),
        (r"'\n'", 10),
        (r"'\''", 39),
        (r"'\377'", 255),
        (r"'\xFF'", 255),
        (r"'\u03c0'", 960),
        (r"'\U0001f680'", 128640),
    ] {
        assert_eq!(
            translator
                .translate(&print_go(literal), "go", "python", Mode::default())
                .unwrap(),
            format!("print({code})\n")
        );
    }
    assert_eq!(
        translator
            .translate(&print_go("`a\\n\r\nb`"), "go", "python", Mode::default())
            .unwrap(),
        "print(\"a\\\\n\\nb\")\n"
    );
}

#[test]
fn go_rejects_malformed_runes_and_unclosed_raw_literals() {
    for literal in [
        "''",
        "'xy'",
        r"'\400'",
        r"'\x1'",
        r"'\777'",
        r"'\uD800'",
        r"'\U00110000'",
        "'\\\"'",
        r"'\z'",
        r"'\+01'",
        "`oops",
    ] {
        assert!(
            Translator::new().to_meta(&print_go(literal), "go").is_err(),
            "{literal}"
        );
    }
}

#[test]
fn go_parallel_declaration_captures_calls_in_order() {
    let source = "func main(){a,b := first(),second(); fmt.Println(a,b)}";
    let result = Translator::new()
        .translate(source, "go", "javascript", Mode::default())
        .unwrap();
    assert_eq!(
        result,
        "const utAssignment5 = first();\nconst utAssignment7 = second();\nconst a = utAssignment5;\nconst b = utAssignment7;\nconsole.log(`${a} ${b}`);\n"
    );
}

#[test]
fn go_fibonacci_update_captures_both_old_values() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source =
        "package main\nimport \"fmt\"\nfunc main(){a,b := 1,2; a,b = b,a+b; fmt.Println(a,b)}";
    for to in ["python", "rust", "javascript"] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "go"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{:?}", report.differences);
        let changed = report.translation.replace("a + b", "a + a");
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn go_rejects_uncertain_bindings_and_non_scalar_targets() {
    let translator = Translator::new();
    for statement in [
        "a,b = 1,2",
        "a := 1; a,b := 2,3",
        "a,b := a,1",
        "a,b := pair()",
        "a,b := 1,2,3",
        "a,a := 1,2",
        "n1,n_1 := 1,2",
        "a,_ := 1,2",
        "a,b[0] = 1,2",
        "a,b := 1,2; A,b = b,a",
    ] {
        let source = format!("func main(){{{statement}}}");
        assert!(translator.to_meta(&source, "go").is_err(), "{statement}");
    }
}

#[test]
fn javascript_ternary_returns_and_arrows_only_evaluate_the_selected_arm() {
    let translator = Translator::new();
    for language in ["javascript", "typescript"] {
        let translate = |source: &str| {
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap()
        };
        let explicit = translate(
            "function pick(x){if(x>0){if(x>1){return first();}else{return second();}}else if(x<0){return -1;}else{return 0;}}",
        );
        for expression in [
            "x > 0 ? x > 1 ? first() : second() : x < 0 ? -1 : 0",
            "(x > 0 ? (x > 1 ? first() : second()) : (x < 0 ? -1 : 0))",
        ] {
            for source in [
                format!("function pick(x){{return {expression}}}"),
                format!("const pick = (x) => {expression};"),
            ] {
                assert_eq!(translate(&source), explicit);
            }
        }
        assert_eq!(
            translate("function pick(){return check() ? first() : second();}"),
            "def pick():\n    if check():\n        return first()\n    else:\n        return second()\n"
        );
        for body in ["x ? 1", "x ? : 2", "x ? 1 :", "x ? 1; : 2", "? 1 : 2"] {
            let source = format!("function f(x){{return {body};}}");
            assert!(translator.to_meta(&source, language).is_err(), "{source}");
        }
    }
}

#[test]
fn ternary_in_a_returned_arrow_belongs_to_the_lambda() {
    let meta = Translator::new()
        .to_meta("function pick(){return x => x > 1 ? 1 : 0;}", "javascript")
        .unwrap();
    let result = meta.nodes("functions")[0]
        .node("body")
        .unwrap()
        .nodes("statements")[0];
    assert!(result.is("Return"));
    let lambda = result.node("value").unwrap();
    assert!(lambda.is("BlockLambda"));
    assert!(lambda.node("body").unwrap().nodes("statements")[0].is("If"));
}

#[test]
fn ternary_compares_all_arms_even_when_the_example_calls_one() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "const sign = x => x > 0 ? 1 : x < 0 ? -1 : 0; console.log(sign(7));";
    for to in ["go", "rust", "python"] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "javascript"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{:?}", report.differences);
        let changed = report.translation.replace("return -1", "return -2");
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn absolute_dotted_python_imports_retain_paths_aliases_and_wildcards() {
    let source = "from package.module.sub import item, other as alias\nfrom package.module import *; print(1)";
    let program = Translator::new().to_meta(source, "python").unwrap();
    assert_eq!(
        program.texts("imports"),
        [
            "from package.module.sub import item , other as alias",
            "from package.module import *",
        ]
    );
    assert_eq!(program.node("main").unwrap().nodes("statements").len(), 1);
}

#[test]
fn malformed_dotted_python_imports_are_rejected() {
    let translator = Translator::new();
    for source in [
        "from a..b import c",
        "from a.b import",
        "from a.b import x as",
        "from a.b import x as class",
        "from a.b import x,",
        "from a.b import *, x",
        "from a.b import x + 1",
    ] {
        assert!(translator.to_meta(source, "python").is_err(), "{source}");
    }
}

#[test]
fn scalar_constants_keep_file_and_local_values_in_declaration_order() {
    let translator = Translator::new();
    let go = "package main\nconst limit=4\nfunc main(){const label string=\"count\"; fmt.Println(label); fmt.Println(limit)}";
    let rust = r#"const LIMIT:usize=4; fn main(){const LABEL:&str="count"; println!("{}",LABEL); println!("{}",LIMIT);}"#;
    for (language, source) in [("go", go), ("rust", rust)] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "limit = 4\nlabel = \"count\"\nprint(label)\nprint(limit)\n"
        );
    }
}

#[test]
fn scalar_constants_keep_boolean_conditions_and_real_values() {
    let translator = Translator::new();
    let go = "func main(){const scale float64=1.5; const flag=true; if flag {fmt.Println(scale)}}";
    let rust =
        r#"fn main(){const SCALE:f64=1.5; const FLAG:bool=true; if FLAG {println!("{}",SCALE);}}"#;
    for (language, source) in [("go", go), ("rust", rust)] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "scale = 1.5\nflag = True\nif flag:\n    print(scale)\n"
        );
    }
}

#[test]
fn scalar_constants_reject_invalid_initializers_writes_and_scope_changes() {
    let translator = Translator::new();
    for (language, source) in [
        ("go", "const limit int"),
        ("go", "const limit = read()"),
        ("go", "const limit bool = 1"),
        ("go", "func main(){const n=4; n++}"),
        ("go", "func main(){const x=1; x := 2}"),
        ("go", "func main(){if true {const x=1};fmt.Println(x)}"),
        ("go", "const limit=4\nfunc read() int {return limit}"),
        ("rust", "const LIMIT=2;"),
        ("rust", "const LIMIT:i64=2"),
        ("rust", "const LIMIT:usize=-1;"),
        ("rust", "const LABEL:&str='a';"),
        ("rust", "const LIMIT:i32=2147483648;"),
        ("rust", "fn main(){const N:i64=1; N+=1;}"),
        ("rust", "const N:i64=1; fn main(){let n=2;}"),
        ("rust", "const N:i64=1; fn read()->i64{return N;}"),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}

#[test]
fn python_enumeration_evaluates_once_and_advances_before_continue_or_index_writes() {
    let translator = Translator::new();
    let source = "for i, x in enumerate(read(), -2):\n    if i == 2: continue\n    print(i)\n    i = 9\n    print(x)";
    assert_eq!(
        translator
            .translate(source, "python", "python", Mode::default())
            .unwrap(),
        "ut_enumerate1 = -2\nfor ut_element1 in read():\n    i = ut_enumerate1\n    x = ut_element1\n    ut_enumerate1 += 1\n    if i == 2:\n        continue\n    print(i)\n    i = 9\n    print(x)\n"
    );
    assert_eq!(
        translator
            .translate(
                "for i, x in enumerate(xs): print(x)",
                "python",
                "python",
                Mode::default()
            )
            .unwrap(),
        "ut_enumerate1 = 0\nfor ut_element1 in xs:\n    i = ut_enumerate1\n    x = ut_element1\n    ut_enumerate1 += 1\n    print(x)\n"
    );
}

#[test]
fn python_enumeration_rejects_uncertain_bindings_and_unsupported_iteration_forms() {
    let translator = Translator::new();
    for source in [
        "for i, i in enumerate(xs): print(i)",
        "for i, x in enumerate(xs, read()): print(i)",
        "for i, x in zip(a,b): print(i)",
        "for i, x in enumerate(xs): print(i)\nprint(x)",
        "enumerate = custom\nfor i, x in enumerate(xs): print(i)",
    ] {
        assert!(translator.to_meta(source, "python").is_err(), "{source}");
    }
}

#[test]
fn javascript_array_keys_enumerate_holes_in_order_and_preserve_empty_results() {
    let translator = Translator::new();
    for language in ["javascript", "typescript"] {
        for (source, expected) in [
            (
                "const a=[...Array(4).keys()]; console.log(a[2]);",
                "a = [0, 1, 2, 3]\nprint(a[2])\n",
            ),
            ("const a=[...Array(0).keys()];", "a = []\n"),
            (
                "const a=[...Array(4).keys()].map(x=>x+1);",
                "a = [x + 1 for x in [0, 1, 2, 3]]\n",
            ),
        ] {
            assert_eq!(
                translator
                    .translate(source, language, "python", Mode::default())
                    .unwrap(),
                expected
            );
        }
    }
}

#[test]
fn javascript_index_spreads_reject_uncertain_constructors_lengths_and_methods() {
    let translator = Translator::new();
    for source in [
        "const Array = custom; const a=[...Array(4).keys()];",
        "const a=[...Array(-1).keys()];",
        "const a=[...Array(1.5).keys()];",
        "const a=[...Array(1025).keys()];",
        "const a=[...Array(600).keys()]; const b=[...Array(600).keys()];",
        "const a=[...Array(read()).keys()];",
        "const a=[...Array(3).values()];",
        "const a=[...Array(3,4).keys()];",
    ] {
        assert!(
            translator.to_meta(source, "javascript").is_err(),
            "{source}"
        );
    }
}

#[test]
fn rust_closures_distinguish_empty_parameters_typed_blocks_and_logical_or() {
    let source = r#"fn main(){let answer=|| 42; let add=|x: i64, y: i64| -> i64 { x+y }; let outside=|x| x == 0 || x > 10; println!("{}", outside(add(answer(), 1)));}"#;
    assert_eq!(
        Translator::new()
            .translate(source, "rust", "python", Mode::default())
            .unwrap(),
        "answer = lambda: 42\nadd = lambda x, y: x + y\noutside = lambda x: x == 0 or x > 10\nprint(outside(add(answer(), 1)))\n"
    );
}

#[test]
fn rust_closures_keep_iterator_calls_and_respect_a_block_semicolon() {
    let source = "fn main(){let it=items.map(|x| { x*2 }); let discard=|x| { x*2; };}";
    let program = Translator::new().to_meta(source, "rust").unwrap();
    let statements = program.node("main").unwrap().nodes("statements");
    let it = statements[0].node("value").unwrap();
    let discard = statements[1].node("value").unwrap();
    assert!(it.is("Call"));
    assert!(it.nodes("arguments")[0].is("Lambda"));
    assert!(discard.is("BlockLambda"));
    assert!(discard.node("body").unwrap().nodes("statements")[0].is("Evaluate"));
}

#[test]
fn rust_closures_reject_malformed_mutable_and_unsupported_bindings() {
    let translator = Translator::new();
    for expression in [
        "|x,x| x",
        "|x_1,x1| x1",
        "|x x| x",
        "|x|",
        "|_| 1",
        "|mut x| x",
        "|&x| x",
        "|x: Custom| x",
        "|x| -> i64 x",
        "|x| { x = 2; x }",
        "|x| { total += x; }",
    ] {
        let source = format!("fn main(){{let f = {expression};}}");
        assert!(translator.to_meta(&source, "rust").is_err(), "{expression}");
    }
}

#[test]
fn go_if_initializers_run_once_in_their_branch() {
    let source = "package main\nfunc main(){if x := f(); x<1 {fmt.Println(x)} else if y := next(); y>0 {fmt.Println(y)} else {fmt.Println(x)}}";
    assert_eq!(
        Translator::new()
            .translate(source, "go", "python", Mode::default())
            .unwrap(),
        "x = f()\nif x < 1:\n    print(x)\nelse:\n    y = next()\n    if y > 0:\n        print(y)\n    else:\n        print(x)\n"
    );
}

#[test]
fn go_if_initializers_reject_invalid_escaping_and_shadowed_bindings() {
    let translator = Translator::new();
    for body in [
        "if _ := 1; true {}",
        "if x := nil; x==nil {}",
        "if x := 1; true {fmt.Println(obj.x)}",
        "if x := x; x>0 {}",
        "if x := 1; x>0 {x:=3; fmt.Println(x)}",
        "x:=1; if x:=2; x>0 {}",
        "if x:=1; x>0 {}; fmt.Println(x)",
        "if x_1:=1; x_1>0 {}; x1:=3",
    ] {
        let source = format!("package main\nfunc main(){{{body}}}");
        assert!(translator.to_meta(&source, "go").is_err(), "{body}");
    }
}

#[test]
fn go_scalar_variables_get_independent_zero_values() {
    let source = "package main\nfunc main(){var a, b int; var ok bool; var message string; var x,y float64; a+=1; fmt.Println(a);fmt.Println(b);fmt.Println(ok);fmt.Println(message);fmt.Println(x);fmt.Println(y)}";
    assert_eq!(
        Translator::new()
            .translate(source, "go", "python", Mode::default())
            .unwrap(),
        "a = 0\nb = 0\nok = False\nmessage = \"\"\nx = 0.0\ny = 0.0\na += 1\nprint(a)\nprint(b)\nprint(ok)\nprint(message)\nprint(x)\nprint(y)\n"
    );
}

#[test]
fn go_scalar_declarations_preserve_initializers_and_reject_ambiguous_lists() {
    let translator = Translator::new();
    assert_eq!(
        translator
            .translate(
                "func main(){var x bool = true;fmt.Println(x)}",
                "go",
                "python",
                Mode::default()
            )
            .unwrap(),
        "x = True\nprint(x)\n"
    );
    for body in [
        "var a, a int",
        "var x1, x_1 int",
        "var a, b int = 1",
        "var a, b",
    ] {
        let source = format!("func main(){{{body}}}");
        assert!(translator.to_meta(&source, "go").is_err(), "{body}");
    }
}

#[test]
fn indexed_increment_statements_preserve_the_chosen_slot() {
    let translator = Translator::new();
    for language in ["go", "javascript", "typescript", "c", "cpp", "java"] {
        let expected = translator
            .to_meta("days[dates[i] % 100] += 1; days[0] -= 1;", language)
            .unwrap();
        let source = "days[dates[i] % 100]++; days[0]--;";
        assert_eq!(translator.to_meta(source, language).unwrap(), expected);
    }
    for (language, source) in [
        ("go", "days[next()]++;"),
        ("javascript", "counts[ids[next()]]--;"),
        ("python", "days[i]++"),
        ("rust", "days[i]++;"),
    ] {
        assert!(translator.to_meta(source, language).is_err());
    }
}

#[test]
fn go_fixed_arrays_keep_types_inferred_lengths_and_zeroes() {
    let source = "package main\nvar labels=[...]string{\"up\", \"down\",}\nfunc main(){a:=[2]int{-1,2}; x:=[3]float64{1.5};fmt.Println(a[0]);fmt.Println(labels[1]);fmt.Println(x[2])}";
    assert_eq!(
        Translator::new()
            .translate(source, "go", "python", Mode::default())
            .unwrap(),
        "labels = [\"up\", \"down\"]\na = [-1, 2]\nx = [0.0] * 3\nx[0] = 1.5\nprint(a[0])\nprint(labels[1])\nprint(x[2])\n"
    );
}

#[test]
fn go_fixed_arrays_keep_padding_compact_and_permit_read_only_range() {
    let source = "func main(){a:=[1000000]int{1};fmt.Println(len(a));b:=[...]int{1,2};for _,v:=range b {fmt.Println(v)}}";
    assert_eq!(
        Translator::new()
            .translate(source, "go", "python", Mode::default())
            .unwrap(),
        "a = [0] * 1000000\na[0] = 1\nprint(len(a))\nb = [1, 2]\nfor v in b:\n    print(v)\n"
    );
}

#[test]
fn go_fixed_arrays_reject_invalid_bounds_mixed_types_and_escaping_copies() {
    let translator = Translator::new();
    for body in [
        "a:=[1]int{1,2};fmt.Println(a[0])",
        "a:=[018]int{1};fmt.Println(a[0])",
        "a:=[1]int{1.5};fmt.Println(a[0])",
        "a:=[...]string{1};fmt.Println(a[0])",
        "a:=[...]int{1,2\n};fmt.Println(a[0])",
        "a:=[1]int{1};b:=a;b[0]=2;fmt.Println(a[0])",
        "a:=[1]int{1};consume(a)",
        "a:=[1]int{1};for _,v:=range a {a[0]=v}",
        "a:=[1]int{1};a=[1]int{2};fmt.Println(a[0])",
    ] {
        let source = format!("func main(){{{body}}}");
        assert!(translator.to_meta(&source, "go").is_err(), "{body}");
    }
}

#[test]
fn go_tagged_switch_captures_once_and_checks_cases_before_default() {
    let source = "func main(){switch f(){default:fmt.Println(0);case 1,second():fmt.Println(1);case 3:fmt.Println(2)}}";
    assert_eq!(
        Translator::new()
            .translate(source, "go", "python", Mode::default())
            .unwrap(),
        "ut_switch6 = f()\nif ut_switch6 == 1 or ut_switch6 == second():\n    print(1)\nelif ut_switch6 == 3:\n    print(2)\nelse:\n    print(0)\n"
    );
}

#[test]
fn go_tagged_switch_rejects_initializers_breaks_and_fallthrough() {
    let translator = Translator::new();
    for body in [
        "switch x := f();x {case 1:fmt.Println(2)}",
        "switch x {case 1:break;}",
        "switch x {case 1:fallthrough;case 2:fmt.Println(2)}",
    ] {
        let source = format!("func main(){{{body}}}");
        assert!(translator.to_meta(&source, "go").is_err(), "{body}");
    }
}

#[test]
fn rust_text_delimiters_and_line_continuations() {
    let translator = Translator::new();
    for (literal, expected) in [
        ("r\"\\n\"", "print(\"\\\\n\")\n"),
        ("r##\"t\\n\"#\r\nabc\"##", "print(\"t\\\\n\\\"#\\nabc\")\n"),
        ("\"a\\\r\n \t\n b\\x21\\u{1_f980}\"", "print(\"ab!🦀\")\n"),
        ("\"ab\\\\\n cd\"", "print(\"ab\\\\\\n cd\")\n"),
    ] {
        let source = format!("fn main(){{println!(\"{{}}\",{literal});}}");
        assert_eq!(
            translator
                .translate(&source, "rust", "python", Mode::default())
                .unwrap(),
            expected
        );
    }
}

#[test]
fn rust_text_rejects_bad_delimiters_and_escapes() {
    let translator = Translator::new();
    let hashes = "#".repeat(256);
    for literal in [
        "r##\"abc\"#",
        &format!("r{hashes}\"x\"{hashes}"),
        "\"a\rb\"",
        "\"\\x80\"",
        "\"\\u{d800}\"",
        "\"\\q\"",
    ] {
        let source = format!("fn main(){{let s = {literal};}}");
        assert!(translator.to_meta(&source, "rust").is_err());
    }
}

#[test]
fn decimal_parts_preserve_fractional_values_and_ranges() {
    let translator = Translator::new();
    for (language, source) in [
        ("python", "print(.5, 2., 1_000, 1_2.3_4e0_1)"),
        ("javascript", "console.log(.5, 2., 1_000, 1_2.3_4e0_1);"),
        ("go", "func main(){fmt.Println(.5, 2., 1_000, 1_2.3_4e0_1)}"),
        (
            "rust",
            r#"fn main(){println!("{} {} {} {}", 0.5, 2., 1_000, 1_2.3_4e0_1);}"#,
        ),
    ] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "print(f\"{0.5} {2.0} {1000} {123.4}\")\n"
        );
    }
    let source = r#"fn main(){for i in 1_0..1_2 {println!("{}",i);}}"#;
    assert_eq!(
        translator
            .translate(source, "rust", "python", Mode::default())
            .unwrap(),
        "for i in range(10, 12):\n    print(i)\n"
    );
}

#[test]
fn decimal_literals_reject_invalid_fractions_separators_octal_and_lossy_integers() {
    let translator = Translator::new();
    for (language, source) in [
        ("python", "x=1__2"),
        ("javascript", "console.log(9_007_199_254_740_993);"),
        ("go", "func main(){fmt.Println(0_8)}"),
        ("rust", "fn main(){let x=.5;}"),
    ] {
        assert!(translator.to_meta(source, language).is_err());
    }
}

#[test]
fn python_adjacent_literals_decode_each_prefix_separately() {
    let translator = Translator::new();
    for (literal, expected) in [
        (r#"r"\n" "\x21" u"\u03c0\U0001f980""#, "\\n!π🦀"),
        ("R\"\"\"a\\t\r\nb\"\"\"", "a\\t\nb"),
        (r#"r"a\"b""#, "a\\\"b"),
        ("(\"\\1\"\n  \"23\" \"\\041\" \"\\d\")", "\x0123!\\d"),
        ("\"a\\\r\nb\" \\\n   r\"c\\\nd\"", "abc\\\nd"),
        (r#""\a\b\f\v\t\n\r""#, "\x07\x08\x0c\x0b\t\n\r"),
    ] {
        let program = translator
            .to_meta(&format!("x = {literal}"), "python")
            .unwrap();
        let assignment = &program.node("main").unwrap().nodes("statements")[0];
        assert_eq!(
            assignment.node("value").unwrap().str("value"),
            Some(expected)
        );
    }
}

#[test]
fn python_continuations_keep_the_suite_boundary() {
    let translator = Translator::new();
    let source = "if True:\n    x = 1 + \\\r\n 2\n    print(x)\nprint(0)\n";
    assert_eq!(
        translator
            .translate(source, "python", "python", Mode::default())
            .unwrap(),
        "if True:\n    x = 1 + 2\n    print(x)\nprint(0)\n"
    );
    let program = translator.to_meta("x = \"a\"\n\"b\"\n", "python").unwrap();
    assert_eq!(program.node("main").unwrap().nodes("statements").len(), 2);
}

#[test]
fn python_text_rejects_broken_continuations_and_unsupported_forms() {
    let translator = Translator::new();
    for source in [
        "x = 2 \\\n",
        "x = 1 + \\ \n2",
        r#"x = r"abc\""#,
        r#"x = "\x1" "2""#,
        r#"x = "\uD800""#,
        r#"x = "\U00110000""#,
        r#"x = "\N{SPACE}""#,
        r#"x = b"bytes""#,
        r#"x = rf"{x}""#,
    ] {
        assert!(translator.to_meta(source, "python").is_err(), "{source}");
    }
}

#[test]
fn conditional_arguments_evaluate_between_neighbours_once_and_lazily() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source =
        "const answer = combine(first(), check() ? left() : other() ? third() : right(), last());";
    let explicit = "const answer = combine(first(), (() => {if(check()){return left();}else if(other()){return third();}else{return right();}})(), last());";
    for language in ["javascript", "typescript"] {
        let translate = |input| {
            translator
                .translate(input, language, language, Mode::default())
                .unwrap()
        };
        assert_eq!(translate(source), translate(explicit));
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, language),
                (translation, language),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{:?}", report.differences);
        let changed = report
            .translation
            .replace("return third()", "return left()");
        assert!(!check(Some(&changed)).equivalent);
    }
}

#[test]
fn arithmetic_stays_outside_both_arms_of_a_nested_return_operand() {
    let source = "function pick(n){return 1 + (n > 0 ? 2 : 3);}";
    let output = Translator::new()
        .translate(source, "javascript", "javascript", Mode::default())
        .unwrap();
    assert!(output.contains("return 1 + (() => {"));
    assert!(output.contains("return 3;"));
}

#[test]
fn conditional_values_reject_empty_arms_and_scope_sensitive_operands() {
    let translator = Translator::new();
    for expression in [
        "x ? : 2",
        "x ? 1 :",
        "x ?? y",
        "x?.flag ? 1 : 0",
        "x ? return : 0",
        "x ? 1 : break",
        "this.x ? 1 : 2",
        "x ? eval(\"x\") : y",
        "x ? 1 : arguments[0]",
    ] {
        let source = format!("const n = {expression};");
        assert!(
            translator.to_meta(&source, "javascript").is_err(),
            "{source}"
        );
    }
}

#[test]
fn nested_conditional_values_work_in_every_direction() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let input = "function pick(n){return 1 + (n > 0 ? n < 3 ? 2 : 3 : n < -1 ? 4 : 5);} console.log(pick(7));";
    let languages = ["javascript", "python", "go", "rust"];
    for from in languages {
        let source = if from == "javascript" {
            input.to_owned()
        } else {
            translator
                .translate(input, "javascript", from, Mode::default())
                .unwrap()
        };
        for to in languages {
            let check = |translation: Option<&str>| {
                check_equivalence(
                    &translator,
                    (&source, from),
                    (translation, to),
                    Options::default(),
                )
                .unwrap()
            };
            let report = check(None);
            assert!(
                report.equivalent,
                "{from} to {to}: {:?}",
                report.differences
            );
            let changed = report.translation.replacen('5', "6", 1);
            assert!(!check(Some(&changed)).equivalent, "{from} to {to}");
        }
    }
}

#[test]
fn lazy_branches_stay_at_the_original_call_argument() {
    let translator = Translator::new();
    let source = "const x = combine(first(), check() ? left() : right(), last());";
    let write = |target| {
        translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap()
    };
    assert!(write("python").contains("combine(first(), (left() if check() else right()), last())"));
    assert!(
        write("rust")
            .contains("combine(first(), (if check() { left() } else { right() }), last())")
    );
}

#[test]
fn python_still_rejects_general_statement_closures() {
    let translator = Translator::new();
    for expression in [
        "(() => {if (x) {return 1;}})()",
        "(() => {if (x) {log();return 1;} else {return 2;}})()",
        "((x) => {if (x) {return 1;} else {return 2;}})(true)",
        "consume(() => {if (x) {return 1;} else {return 2;}})",
    ] {
        let source = format!("const a = x ? 1 : 2; const b = {expression};");
        let error = translator
            .translate(&source, "javascript", "python", Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("statement-closure"), "{error}");
    }
}

#[test]
fn conditional_values_reject_partial_malformed_and_scope_sensitive_choices() {
    let translator = Translator::new();
    for (language, source) in [
        ("python", "x = a if else b"),
        ("python", "x = a if b if c else d else e"),
        ("python", "x = locals() if a else b"),
        ("rust", "fn main(){ let x = if true { 1 }; }"),
        ("rust", "fn main(){ let x = if true { 1; } else { 2 }; }"),
        (
            "go",
            "func main(){ x := (func() int { if true {return 1} })() }",
        ),
        (
            "go",
            "func main(){ x := (func() int { if true {return 1} else {return 0} })(5) }",
        ),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}

#[test]
fn go_and_rust_choices_require_a_common_result_type() {
    let source = r#"const x = true ? 1 : "no";"#;
    let translator = Translator::new();
    for to in ["go", "rust"] {
        let error = translator
            .translate(source, "javascript", to, Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("common result type"), "{error}");
    }
    let python = translator
        .translate(source, "javascript", "python", Mode::default())
        .unwrap();
    assert!(python.contains(r#"1 if True else "no""#));
}

#[test]
fn go_grouped_constants_repeat_literals_and_reset_iota() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "package main\nconst (base=8\none int=iota // index\ntwo\nleft=4; right)\nfunc main(){const (first=iota; second); fmt.Println(base,one,two,left,right,first,second)}";
    let explicit = "package main\nconst base=8\nconst one int=1 // index\nconst two int=2\nconst left=4\nconst right=4\nfunc main(){const first=0; const second=1; fmt.Println(base,one,two,left,right,first,second)}";
    for to in ["go", "rust", "python", "javascript"] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "go"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{to}: {:?}", report.differences);
        assert_eq!(
            report.translation,
            translator
                .translate(explicit, "go", to, Mode::default())
                .unwrap()
        );
        let changed = report.translation.replacen('8', "9", 1);
        assert!(!check(Some(&changed)).equivalent, "{to}");
    }
}

#[test]
fn go_grouped_constants_reject_missing_separators_unsafe_bindings_and_nonliterals() {
    let translator = Translator::new();
    for source in [
        "const (x; y = 2)",
        "const (x=1 y=2)",
        "const (x int\n= 2)",
        "const (x=`a\nb` y=2)",
        "const (x=1; x=2)",
        "const (x=1; y int)",
        "const (x=read())",
        "const (x=iota+1)",
        "const (x bool=iota)",
        "const iota=9\nconst (x=iota)",
        "func main(){const (x=1; y); y++}",
        "const (x=1; y)\nfunc read() int {return y}",
    ] {
        assert!(translator.to_meta(source, "go").is_err(), "{source}");
    }
}

#[test]
fn python_scalar_defaults_fill_only_omitted_arguments() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "def scale(n, factor=2, offset=1):\n    return n * factor + offset\n\nprint(scale(3))\nprint(scale(4, 3))\nprint(scale(6, offset=4))";
    let explicit = "def scale(n, factor, offset):\n    return n * factor + offset\n\nprint(scale(3, 2, 1))\nprint(scale(4, 3, 1))\nprint(scale(6, 2, 4))";
    for to in ["python", "javascript", "go", "rust"] {
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "python"),
                (translation, to),
                Options::default(),
            )
            .unwrap()
        };
        let report = check(None);
        assert!(report.equivalent, "{to}: {:?}", report.differences);
        assert_eq!(
            report.translation,
            translator
                .translate(explicit, "python", to, Mode::default())
                .unwrap()
        );
        let changed = report.translation.replace("6, 2, 4", "6, 3, 4");
        assert!(!check(Some(&changed)).equivalent, "{to}");
    }
}

#[test]
fn python_scalar_defaults_preserve_explicit_call_order_and_recursive_overrides() {
    let translator = Translator::new();
    let source = "def step(n: int, count: int=0):\n    if n < 1: return count\n    return step(n-1,count+1)\n\nprint(step(4))";
    let result = translator
        .translate(source, "python", "javascript", Mode::default())
        .unwrap();
    assert!(result.contains("return step(n - 1, count + 1);"));
    assert!(result.contains("console.log(step(4, 0));"));
    let call =
        "def choose(x, label=\"ok\", flag=True):return x\nprint(choose(first(), flag=second()))";
    let result = translator
        .translate(call, "python", "python", Mode::default())
        .unwrap();
    assert!(result.contains("choose(first(), \"ok\", second())"));
}

#[test]
fn python_scalar_defaults_reject_mutable_values_indirect_uses_and_unsafe_bindings() {
    let translator = Translator::new();
    for source in [
        "def f(x: str=1):return x\nprint(f())",
        "def f(x=1):return x\nprint(f(\"s\"))\nprint(f())",
        "def f(x=1):return x\nprint(f(x=True))\nprint(f())",
        "def f(x=1):return x\nprint(f())\nprint(f\"{f.__defaults__}\")",
        "def f(x=[]):return x\nprint(f())",
        "def f(x=factory()):return x\nprint(f())",
        "def f(x=None):return x\nprint(f())",
        "def f(x=1, y):return y\nprint(f(2,3))",
        "def f(x, x=1):return x\nprint(f(2))",
        "def f(x=1):return x",
        "def f(x=1):return f(x)",
        "def f(x=1):return x\ng=f\nprint(f())",
        "def f(x=1):return x\nf=other\nprint(f())",
        "def outer():\n    def f(x=1):return x\n    return f()\nprint(outer())",
        "def f(x,y=1):return x\nprint(f())",
        "def f(x=1):return x\nprint(f(2,x=3))",
        "def f(x=1):return x\nprint(f(z=2))",
        "def f(x=1,y=2):return x\nprint(f(y=first(),x=last()))",
        "print(f())\ndef f(x=1):return x",
        "@wrap\ndef f(x=1):return x\nprint(f())",
    ] {
        assert!(translator.to_meta(source, "python").is_err(), "{source}");
    }
}

#[test]
fn explicit_parallel_bindings_preserve_writes_and_detect_a_changed_value() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    for (from, source) in [
        ("javascript", "let [a,b]=[41,1]; a+=b; console.log(a);"),
        ("typescript", "const [a,b,]=[41,1,];console.log(a+b);"),
        (
            "rust",
            r#"fn main(){let (mut a,b,)=(41,1,);a+=b;println!("{}",a);}"#,
        ),
        ("python", "a,b=(41),1\n(a,b)=(b,a+b)\nprint(b)"),
    ] {
        for to in ["python", "javascript", "go", "rust"] {
            let check = |translation: Option<&str>| {
                check_equivalence(
                    &translator,
                    (source, from),
                    (translation, to),
                    Options::default(),
                )
                .unwrap()
            };
            let report = check(None);
            assert!(report.equivalent, "{from} {to}: {:?}", report.differences);
            let changed = report.translation.replace("41", "42");
            assert!(!check(Some(&changed)).equivalent, "{from} {to}");
        }
    }
}

#[test]
fn capture_each_initializer_once_before_exposing_either_target() {
    assert_eq!(
        Translator::new()
            .translate(
                "let [a,b]=[first(),second()];",
                "javascript",
                "python",
                Mode::default()
            )
            .unwrap(),
        "ut_assignment2 = first()\nut_assignment4 = second()\na = ut_assignment2\nb = ut_assignment4\n"
    );
}

#[test]
fn parallel_bindings_reject_unknown_shapes_holes_shadowing_and_immutable_writes() {
    let translator = Translator::new();
    for (language, source) in [
        ("javascript", "let [x,y]=pair;"),
        ("javascript", "let [x,,y]=[1,2,3];"),
        ("javascript", "let [x,...y]=[1,2];"),
        ("javascript", "const [x,x]=[1,2];"),
        ("javascript", "const [x,y]=[1,2];y++;"),
        ("javascript", "let [x,y]=[1,y];"),
        ("javascript", "let [x,y]=[1,`${x}`];"),
        ("typescript", "let [x,y]=[1];"),
        ("rust", "let (x,y)=pair();"),
        ("rust", "let (x,y)=(1,2); x=3;"),
        ("rust", "let x=2;let (x,y)=(3,4);"),
        ("rust", "let (x,y)=(1,2)"),
        ("python", "(x,y)=(1,2,3)"),
        ("python", "(x,x)=(1,2)"),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}

#[test]
fn java_array_arguments_and_complete_string_initialization() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    for (source, expected) in [
        (
            r#"function label(words,numbers) { const result = new Array(2).fill(""); result[0] = words[0]; return result[0] + numbers[0]; }
console.log(label(["k"],[7]));"#,
            r#"label(new String[]{"k"}, new int[]{7})"#,
        ),
        (
            r#"function count(words){return words.length;} console.log(count(["yes"])); console.log(count([]));"#,
            "count(new String[]{})",
        ),
        (
            "function first(v){return v[0];} console.log(first([2.5, 3.5]));",
            "first(new double[]{2.5, 3.5})",
        ),
    ] {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "java"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        assert!(
            report.translation.contains(expected),
            "{}",
            report.translation
        );
        if source.contains("label") {
            assert!(
                report
                    .translation
                    .contains("String[] result = new String[2];")
            );
            assert!(report.translation.contains(r#"result[index] = "";"#));
        }
    }
}

#[test]
fn java_text_arrays_distinguish_null_slots_from_complete_fills() {
    let translator = Translator::new();
    assert!(
        translator
            .to_meta(r#"show(new int[]{"x"});"#, "java")
            .is_err()
    );
    for (fill, kind) in [
        ("", "Null"),
        (r#"for(int i=0;i<1;i++){words[i]="";}"#, "Null"),
        (r#"for(int i=0;i<2;i++){words[i]="";}"#, "Text"),
    ] {
        let program = translator
            .to_meta(&format!("String[] words = new String[2];{fill}"), "java")
            .unwrap();
        assert!(
            program.node("main").unwrap().nodes("statements")[0]
                .node("value")
                .unwrap()
                .node("fill")
                .unwrap()
                .is(kind),
            "{fill}"
        );
    }
    assert!(
        translator
            .to_meta("show(new boolean[]{true});", "java")
            .is_err()
    );
}

#[test]
fn wide_integer_products_before_comparison_and_remainder() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "function step(a,b){if(a*10 < b*2147483647){return a*48271%2147483647;}return 0;}console.log(step(100000,2));";
    for (to, suffix, expected) in [
        ("java", "L", "return (int) (a * 48271L % 2147483647);"),
        ("cpp", "LL", "return a * 48271LL % 2147483647;"),
    ] {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        assert!(
            report
                .translation
                .contains(&format!("a * 10{suffix} < b * 2147483647{suffix}"))
        );
        assert!(report.translation.contains(expected));
    }
}

#[test]
fn preserve_java_casts_that_truncate_or_narrow() {
    let translator = Translator::new();
    for source in [
        "double d=2.25; int a=(int)(d*3L%3);",
        "int d=2; int a=(int)(d*4L%3000000000L);",
    ] {
        let program = translator.to_meta(source, "java").unwrap();
        let value = program.node("main").unwrap().nodes("statements")[1]
            .node("value")
            .unwrap();
        assert_eq!(value.str("callee"), Some("int"));
    }
}

#[test]
fn wide_arithmetic_across_function_and_array_boundaries() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "function scale(items,n){const slots=new Array(n).fill(0);slots[n-1]=Math.floor(items[0] * n / 3);return slots[n-1];}console.log(scale([6000000000],3));";
    for (to, expected) in [
        (
            "cpp",
            [
                "#include <cstdint>",
                "std::int64_t ut_integer_floor_divide",
                "std::vector<std::int64_t> slots",
                "6000000000LL",
            ],
        ),
        (
            "java",
            [
                "long utIntegerFloorDivide",
                "new long[]{6000000000L}",
                "new long[Math.toIntExact(n)]",
                "slots[Math.toIntExact(n - 1L)]",
            ],
        ),
    ] {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        for written in expected {
            assert!(
                report.translation.contains(written),
                "{}",
                report.translation
            );
        }
    }
}

#[test]
fn constant_products_widen_before_evaluation_and_small_integers_remain_narrow() {
    let translator = Translator::new();
    let source = "function area(){return 50000 * 50000;}console.log(area());";
    for (to, suffix) in [("cpp", "LL"), ("java", "L")] {
        let wide = translator
            .translate(source, "javascript", to, Mode::default())
            .unwrap();
        assert!(wide.contains(&format!("50000{suffix} * 50000{suffix}")));
        let narrow = translator
            .translate(
                &source.replace("50000", "50"),
                "javascript",
                to,
                Mode::default(),
            )
            .unwrap();
        assert!(narrow.contains("int area("));
    }
}

#[test]
fn java_preserves_non_index_narrowing_and_rejects_real_long_elements() {
    let translator = Translator::new();
    let program = translator
        .to_meta("long x=4000000000L; int k=Math.toIntExact(x);", "java")
        .unwrap();
    let value = program.node("main").unwrap().nodes("statements")[1]
        .node("value")
        .unwrap();
    assert_eq!(value.str("callee"), Some("Math.toIntExact"));
    assert!(
        translator
            .to_meta("show(new long[]{1.5});", "java")
            .is_err()
    );
}

#[test]
fn java_checks_both_wide_slice_positions() {
    use universal_translator::{Options, check_equivalence};
    let source = concat!(
        include_str!("../../examples/programs/substring.js"),
        "\nconsole.log(6000000000);"
    );
    let report = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "java"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(
        report
            .translation
            .contains("Math.toIntExact(1L), Math.toIntExact(4L)")
    );
}

#[test]
fn simultaneous_go_literal_initializers_outside_a_group() {
    assert_eq!(
        Translator::new()
            .translate(
                "func main(){var x,y int = 2,4;fmt.Println(x+y)}",
                "go",
                "python",
                Mode::default()
            )
            .unwrap(),
        "x = 2\ny = 4\nprint(x + y)\n"
    );
}

#[test]
fn go_fixed_array_variables_are_zeroed_independently() {
    let source = "func main(){var a,b [3]int;var words [2]string; a[1]=7; fmt.Println(b[1]); fmt.Println(len(words)); fmt.Println(a[1])}";
    assert_eq!(
        Translator::new()
            .translate(source, "go", "python", Mode::default())
            .unwrap(),
        "a = [0] * 3\nb = [0] * 3\nwords = [\"\"] * 2\na[1] = 7\nprint(b[1])\nprint(len(words))\nprint(a[1])\n"
    );
}

#[test]
fn grouped_go_variables_keep_zero_values_literal_lists_and_semicolons() {
    let source = r#"package main
import "fmt"
func main() {
    var (
        count int
        title, other = "ok", "two"
        x, y int = 2, 4; done bool
        weights [3]float64
    )
    count = x + y
    fmt.Println(count)
    fmt.Println(title)
    fmt.Println(other)
    fmt.Println(done)
    fmt.Println(weights[0])
}"#;
    assert_eq!(
        Translator::new()
            .translate(source, "go", "python", Mode::default())
            .unwrap(),
        "count = 0\ntitle = \"ok\"\nother = \"two\"\nx = 2\ny = 4\ndone = False\nweights = [0.0] * 3\ncount = x + y\nprint(count)\nprint(title)\nprint(other)\nprint(done)\nprint(weights[0])\n"
    );
}

#[test]
fn go_variables_reject_malformed_aliased_or_order_sensitive_specs() {
    let translator = Translator::new();
    for body in [
        "var a [3]int;b:=a;fmt.Println(b[0])",
        "var a [...]int;fmt.Println(a[0])",
        "var a [-1]int;fmt.Println(a[0])",
        "var (n int n string)",
        "var (n int;n bool)",
        "var (x,y int = 1)",
        "var x,y = 1,2,3",
        "var (a bool = 1)",
        "var (n = f();m = n)",
        "var (n\nint)",
        "var (k = 1\n,n = 2)",
        "var (k int\n= 2)",
    ] {
        assert!(
            translator
                .to_meta(&format!("func main(){{{body}}}"), "go")
                .is_err(),
            "{body}"
        );
    }
}

#[test]
fn raw_ecmascript_templates_preserve_literal_parts_and_read_substitutions() {
    let translator = Translator::new();
    for lang in ["javascript", "typescript"] {
        let source = r#"const count = 2; console.log(String.raw`a\n${count}\x42`);"#;
        let plain = r#"const count = 2; console.log(`a\\n${count}\\x42`);"#;
        let read = |s: &str| {
            translator
                .translate(s, lang, "python", Mode::default())
                .unwrap()
        };
        assert_eq!(read(source), read(plain));
        for (body, expected) in [
            (r"a\nb", r"a\\nb"),
            ("a\r\nb\rc", r"a\nb\nc"),
            (r"\${x}\`", r"\\${x}\\`"),
            (r"\u{bad", r"\\u{bad"),
        ] {
            let input = format!("console.log(String.raw`{body}`);");
            assert_eq!(read(&input), format!("print(\"{expected}\")\n"));
        }
        let shadowed = "const String = other; console.log(String.raw`x`);";
        assert!(translator.to_meta(shadowed, lang).is_err());
    }
}

#[test]
fn distinguishes_physical_line_breaks_and_escaped_cr_in_ecmascript_templates() {
    let translator = Translator::new();
    for lang in ["javascript", "typescript"] {
        let source = "const n = 2; console.log(`a\r\nb\rc\\\r\nd${n}\\r`);";
        let target = translator
            .translate(source, lang, "python", Mode::default())
            .unwrap();
        assert!(target.contains(r"a\nb\ncd{n}\r"), "{target}");
        let back = translator
            .translate(&target, "python", lang, Mode::default())
            .unwrap();
        assert!(back.contains(r"${n}\r") && !back.contains('\r'), "{back}");
    }
}
