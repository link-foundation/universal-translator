//! Twin of js/tests/lexical-counters.test.js.
use universal_translator::{Options, Translator, check_equivalence};

fn round_trip(source: &str) -> String {
    let translator = Translator::new();
    let mut last = String::new();
    for target in [
        "r", "zig", "nasm", "gas", "arm64", "cil", "jvm", "llvm", "wat",
    ] {
        let out = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{target} {:?}", out.differences);
        let back = check_equivalence(
            &translator,
            (&out.translation, target),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(back.equivalent, "{target} {:?}", back.differences);
        last = back.translation;
    }
    last
}

#[test]
fn separates_a_counter_from_a_later_local() {
    let result = round_trip(
        "for (let i = 0; i < 2; i++) {
  console.log(i);
}
for (let j = 0; j < 2; j++) {
  let start = 3;
  let stop = 5;
  let i = start;
  while (i < stop) {
    console.log(i);
    i++;
  }
}
",
    );
    assert!(result.contains("console.log(iCounter);"));
    assert!(result.contains("console.log(i);"));
}

#[test]
fn recovers_an_independent_nested_counter_in_zig() {
    let source = "for (let i = 0; i < 2; i++) {
  console.log(i);
}
for (let j = 0; j < 1; j++) {
  if (j === 0) {
    for (let i = 3; i < 5; i++) {
      console.log(i);
    }
  }
}
";
    let out = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "zig"),
        Options::default(),
    )
    .unwrap();
    assert!(out.equivalent, "{:?}", out.differences);
}

#[test]
fn preserves_outer_bindings_and_avoids_existing_names() {
    let result = round_trip(
        "let iCounter = 9;
let i = 12;
for (let i = 0; i < 2; i++) {
  for (let i = 3; i < 5; i++) {
    console.log(i);
  }
  console.log(i);
}
i = i + 1;
console.log(iCounter);
console.log(i);
",
    );
    for name in ["i", "iCounter", "iCounter2", "iCounter3"] {
        assert!(
            result.contains(&format!("console.log({name});")),
            "{result}"
        );
    }
}

#[test]
fn assignments_and_var_remain_live_after_the_loop() {
    for init in ["i = 0", "var i = 0"] {
        let result = round_trip(&format!(
            "var i = 9;
for ({init}; i < 2; i++) {{
  console.log(i);
}}
console.log(i);
"
        ));
        assert!(result.contains("while ("), "{result}");
        assert!(result.trim_end().ends_with("console.log(i);"), "{result}");
    }
}

#[test]
fn sibling_python_loops_keep_their_index_name() {
    let source = "for i in range(2):\n    print(i)\nfor i in range(2, 5):\n    print(i)\n";
    let out = check_equivalence(
        &Translator::new(),
        (source, "python"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(out.equivalent, "{:?}", out.differences);
    assert!(!out.translation.contains("iCounter"));
}

#[test]
fn distinguishes_a_converted_counter_from_a_separate_local() {
    let source = "while False:\n    i = 3\n    print(i)\nfor i in range(2):\n    print(i)\n";
    let check = |target: Option<&str>| {
        check_equivalence(
            &Translator::new(),
            (source, "python"),
            (target, "javascript"),
            Options::default(),
        )
        .unwrap()
    };
    let result = check(None);
    assert!(result.equivalent, "{:?}", result.differences);
    let changed = result
        .translation
        .replacen("console.log(i);", "console.log(5);", 1);
    assert!(!check(Some(&changed)).equivalent);
}

#[test]
fn reevaluates_changed_classic_loop_bounds_and_counters() {
    let translator = Translator::new();
    for source in [
        "const n = 25; for (let d = 2; d <= Math.trunc(n / d); d++) { console.log(d); }",
        "let limit = 5; for (let j = 0; j < limit; j++) { console.log(j); limit--; }",
        "for (let k = 0; k < 5; k++) { console.log(k); k++; }",
        "for (let index = 0; index < 7; index++) { console.log(index); index += 2; continue; }",
        "let tries = 0; for (var n = 0; n < 7; n += 2) { tries++; if (tries > 5) { break; } if (n === 2) { continue; } for (let j = 0; j < 2; j++) { if (j === 0) { continue; } console.log(n); } } console.log(tries);",
        "const values = [1]; for (let i = 0; i < values.length; i++) { if (i === 0) { values.push(2); } console.log(values[i]); }",
        "const bounds = [3]; for (let j = 0; j < bounds[0]; j++) { console.log(j); bounds[0] = 1; }",
    ] {
        for target in ["python", "rust"] {
            let out = check_equivalence(
                &translator,
                (source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(out.equivalent, "{target} {:?}", out.differences);
            assert!(out.translation.contains("while "), "{}", out.translation);
        }
    }
}

#[test]
fn growing_slice_and_grouped_rust_length_guard() {
    let translator = Translator::new();
    let source =
        "values = [1, 2]\nwhile len(values) < 4:\n    values.append(3)\nprint(len(values))";
    for (target, spelling) in [
        ("go", "values = append(values, 3)"),
        ("rust", "(values.len() as i64) < 4"),
    ] {
        let out = check_equivalence(
            &translator,
            (source, "python"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{:?}", out.differences);
        assert!(out.translation.contains(spelling), "{}", out.translation);
    }
}

#[test]
fn unconditional_go_and_rust_loops_require_a_literal_true_guard() {
    let translator = Translator::new();
    let countdown = "def down(n):\n    while True:\n        if n == 0:\n            return n\n        n -= 1\n\nprint(down(4))";
    for (source, go, rust) in [
        (countdown, "for {", "loop {"),
        ("while True:\n    print(9)\n    break", "for {", "loop {"),
        (
            "while False:\n    print(1)\nprint(0)",
            "for false {",
            "while false {",
        ),
        (
            "flag = True\nwhile flag:\n    print(8)\n    flag = False",
            "for flag {",
            "while flag {",
        ),
    ] {
        for (target, header) in [("go", go), ("rust", rust)] {
            let out = check_equivalence(
                &translator,
                (source, "python"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(out.equivalent, "{:?}", out.differences);
            assert!(out.translation.contains(header), "{}", out.translation);
            let back = check_equivalence(
                &translator,
                (&out.translation, target),
                (None, "javascript"),
                Options::default(),
            )
            .unwrap();
            assert!(back.equivalent, "{:?}", back.differences);
        }
    }
}

#[test]
fn captures_python_range_bounds_before_writes_to_their_sources() {
    let translator = Translator::new();
    for source in [
        "values = [3]\nfor i in range(values[0]):\n    print(i)\n    values[0] = 1",
        "range_end = 42\nstart = 1\nlimit = 4\nfor i in range(start, limit):\n    limit = 0\n    print(i)\nprint(range_end)",
        "items = [5, 6]\nfor i in range(len(items)):\n    print(i)\n    if i < 2:\n        items.append(7)\nprint(len(items))",
    ] {
        for target in ["go", "javascript", "rust"] {
            let out = check_equivalence(
                &translator,
                (source, "python"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(out.equivalent, "{:?}", out.differences);
            let back = check_equivalence(
                &translator,
                (&out.translation, target),
                (None, "javascript"),
                Options::default(),
            )
            .unwrap();
            assert!(back.equivalent, "{:?}", back.differences);
            assert!(
                back.translation.contains("rangeEnd"),
                "{}",
                back.translation
            );
        }
    }
}

#[test]
fn does_not_capture_a_length_for_a_nested_read_only_length_call() {
    let source = "function pairs(a) { for (let i = 0; i < a.length; i++) { for (let j = i + 1; j < a.length; j++) { console.log(a[i] + a[j]); } a[i] = 0; } } pairs([1, 2, 4]);";
    let out = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "rust"),
        Options::default(),
    )
    .unwrap();
    assert!(out.equivalent, "{:?}", out.differences);
}

#[test]
fn declares_later_writes_after_fresh_python_loop_bindings() {
    let translator = Translator::new();
    for iterable in ["range(len(values))", "values"] {
        let source = format!(
            "values = [1, 2]\nfor i in {iterable}:\n    print(i)\nfor step in range(2):\n    i = step + 3\n    while i > 0:\n        print(i)\n        i -= 1\n"
        );
        for (target, declaration) in [
            ("go", "i := step"),
            ("rust", "let mut i"),
            ("javascript", "let i = step"),
        ] {
            let out = check_equivalence(
                &translator,
                (&source, "python"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(out.equivalent, "{:?}", out.differences);
            assert!(out.translation.contains(declaration), "{}", out.translation);
        }
    }
}

#[test]
fn scala_lowers_conditional_restarts_after_allocating_array_storage() {
    let source = "const numbers = [];
numbers.push(3);
numbers.push(4);
for (let i = 0; i < 2; i++) {
    if (i === 0) {
        continue;
    }
    console.log(numbers[i]);
}";
    let translator = Translator::new();
    for target in ["scala", "scala@2.9"] {
        let out = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{target} {:?}", out.differences);
        let back = check_equivalence(
            &translator,
            (&out.translation, target),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(back.equivalent, "{target} {:?}", back.differences);
    }
}

#[test]
fn descending_index_is_declared_after_a_counting_loop() {
    let translator = Translator::new();
    for (language, source) in [
        (
            "go",
            r#"package main
import "fmt"
func main() {
    for n := 0; n < 2; n++ {
        fmt.Println(n)
    }
    for n := 3; n > 1; n-- {
        fmt.Println(n)
    }
}"#,
        ),
        (
            "javascript",
            "for (let n = 0; n < 2; n++) { console.log(n); } for (let n = 3; n > 1; n--) { console.log(n); }",
        ),
        (
            "c",
            r#"#include <stdio.h>
int main(void) { for (int n = 0; n < 2; n++) { printf("%d\n", n); } for (int n = 3; n > 1; n--) { printf("%d\n", n); } return 0; }"#,
        ),
    ] {
        for target in ["javascript", "python", "rust"] {
            let out = check_equivalence(
                &translator,
                (source, language),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(out.equivalent, "{language} {target} {:?}", out.differences);
            if target == "javascript" {
                assert!(
                    out.translation.contains("let n = 3;"),
                    "{}",
                    out.translation
                );
            }
        }
    }
}

#[test]
fn go_branch_declaration_expires_before_later_loop_initializer() {
    let source = r#"package main
import "fmt"
func main() {
    total := 0
    if true {
        k := 9
        fmt.Println(k)
        total = k
    }
    for k := 1; k < 5; k += 2 {
        fmt.Println(k)
        total += k
    }
    fmt.Println(total)
}"#;
    let translator = Translator::new();
    for target in ["javascript", "python", "rust"] {
        let out = check_equivalence(
            &translator,
            (source, "go"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{target} {:?}", out.differences);
        if target == "javascript" {
            assert!(
                out.translation.contains("let k = 1;"),
                "{}",
                out.translation
            );
            assert!(
                !out.translation.contains("let total = k;"),
                "{}",
                out.translation
            );
        }
    }
}

#[test]
fn separates_foreach_elements_from_subsequent_implicit_declarations() {
    let translator = Translator::new();
    for target in ["ruby", "php", "python"] {
        for source in [
            "const a = [1, 2]; for (const x of a) { console.log(x); } const x = 4; console.log(x);",
            "let x = 0; const a = [1, 2]; for (const item of a) { x += item; } x = 4; console.log(x);",
        ] {
            let out = check_equivalence(
                &translator,
                (source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(out.equivalent, "{target} {:?}", out.differences);
            let back = check_equivalence(
                &translator,
                (&out.translation, target),
                (None, "javascript"),
                Options::default(),
            )
            .unwrap();
            assert!(back.equivalent, "{target} {:?}", back.differences);
        }
    }
}

#[test]
fn preserves_a_previous_binding_or_read_of_an_implicit_loop_variable() {
    let translator = Translator::new();
    for (language, iteration, init, show, increment, assign) in [
        (
            "ruby",
            "a = [1, 2]\nfor x in a\n  puts x\nend",
            "x = 0",
            "puts x",
            "x += 2",
            "x = 4",
        ),
        (
            "php",
            "$a = [1, 2]; foreach ($a as $x) { echo $x, PHP_EOL; }",
            "$x = 0;",
            "echo $x, PHP_EOL;",
            "$x += 2;",
            "$x = 4;",
        ),
        (
            "python",
            "a = [1, 2]\nfor x in a:\n    print(x)",
            "x = 0",
            "print(x)",
            "x += 2",
            "x = 4",
        ),
    ] {
        for [first, second] in [[init, iteration], [iteration, show], [iteration, increment]] {
            let source = [first, second, assign].join("\n");
            let program = translator.to_meta(&source, language).unwrap();
            let statements = program.node("main").unwrap().node_list("statements");
            assert!(
                statements.last().unwrap().is("Assignment"),
                "{language} {source}"
            );
        }
    }
}

#[test]
fn zig_mutation_is_local_to_the_writing_function() {
    let source = "function encode(n) {
  let size = 1;
  if (n > 10) {
    size = 2;
  }
  return size;
}
function decode(bytes) {
  const size = bytes.length;
  return size;
}
console.log(encode(11) + decode([3, 4]));
";
    let out = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "zig"),
        Options::default(),
    )
    .unwrap();
    assert!(out.equivalent, "{:?}", out.differences);
    assert!(out.translation.contains("var size: i64"));
    assert!(out.translation.contains("const size: i64"));
}

#[test]
fn normalizes_controlled_counting_loops_and_freezes_changing_range_bounds() {
    let translator = Translator::new();
    for source in [
        "Create pos with value 0.\nWhile pos falls below 3, repeat this:\n  Write pos and end the line.\n  Increase pos by 1.",
        "Create values with value the list (3).\nFor each pos from 0 to item 0 of values minus 1, repeat this:\n  Write pos and end the line.\n  Change item 0 of values to 1.",
        "Create pos with value 0.\nWhile pos falls below 3, repeat this:\n  Increase pos by 1.\nWrite pos and end the line.",
    ] {
        let out = check_equivalence(
            &translator,
            (source, "english"),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{source} {:?}", out.differences);
    }
}

#[test]
fn distinguishes_perl_dereferences_from_the_loop_body() {
    let source = r#"my $items = [5, 8, 13];
for (my $i = scalar(@{$items}) - 1; $i > -1; $i--) {
  print($items->[$i] . "\n");
}
for my $value (@{$items}) {
  print($value . "\n");
}
"#;
    let out = check_equivalence(
        &Translator::new(),
        (source, "perl"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(out.equivalent, "{:?}", out.differences);
    assert!(out.translation.contains("items.length"));
}

#[test]
fn declares_a_local_that_reuses_a_finished_crystal_or_matlab_loop_index() {
    for (language, source) in [
        (
            "crystal",
            "(0...3).each do |i|\n  puts(i)\nend\ni = 7\nputs(i)\n",
        ),
        (
            "matlab",
            "for i = 0:2\n    fprintf('%d\\n', i);\nend\ni = 7;\nfprintf('%d\\n', i);\n",
        ),
    ] {
        let out = check_equivalence(
            &Translator::new(),
            (source, language),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{language}: {:?}", out.differences);
        assert!(
            out.translation.contains("const i = 7;"),
            "{language}: {}",
            out.translation
        );
    }
}

#[test]
fn keeps_zig_mutations_local_to_sibling_loop_bodies() {
    let source = "for (let i = 0; i < 2; i++) {
  const value = i + 1;
  console.log(value);
}
for (let j = 0; j < 2; j++) {
  let value = j + 2;
  if (j === 1) {
    value = 7;
  }
  console.log(value);
}
";
    let out = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "zig"),
        Options::default(),
    )
    .unwrap();
    assert!(out.equivalent, "{:?}", out.differences);
    assert!(out.translation.contains("const value: i64"));
    assert!(out.translation.contains("var value: i64"));
}

#[test]
fn disjoint_rust_locals_with_different_types_use_separate_storage() {
    let source = r#"fn main() {
    let gray_local = 7;
    let mut n = 2;
    while n > 0 {
        let gray = n;
        println!("{}", gray);
        n -= 1;
    }
    let mut gray = vec![3, 4];
    gray[0] = gray[1] + gray_local;
    println!("{}", gray[0]);
}"#;
    let translator = Translator::new();
    for target in ["fortran", "llvm", "wat", "javascript"] {
        let out = check_equivalence(
            &translator,
            (source, "rust"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{target} {:?}", out.differences);
        assert!(
            out.translation.contains("gray_local2") || out.translation.contains("grayLocal2"),
            "{target}"
        );
    }
}

#[test]
fn separates_an_inferred_descending_initializer_from_a_scoped_counter() {
    let source = "for (let n = 0; n < 2; n++) {
  for (let k = 0; k < 2; k++) {
    console.log(k);
  }
  for (let k = 3; k >= 0; k--) {
    console.log(k);
  }
}";
    let back = round_trip(source);
    assert!(back.contains("console.log(kCounter);"), "{back}");
    assert!(back.contains("console.log(k);"), "{back}");
    let translator = Translator::new();
    for target in ["pascal", "ada", "bash"] {
        let out = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(out.equivalent, "{target} {:?}", out.differences);
        let back = check_equivalence(
            &translator,
            (&out.translation, target),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(back.equivalent, "{target} {:?}", back.differences);
    }
}
