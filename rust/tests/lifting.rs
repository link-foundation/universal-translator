mod support;

#[path = "support/machine_examples.rs"]
mod machine_examples;
use machine_examples::{golden, source, tasks};
use std::io::Write;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};

use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader::{read_cil, read_jvm, read_nasm};
use universal_translator::translator::{Translator, machine_target_ids};
use universal_translator::{Mode, Options};

fn translate(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate(source, from, to, Mode::ContextDependent)
        .unwrap_or_else(|error| panic!("{from} -> {to}: {error}"))
}

/// What JavaScript source prints when execution is enabled and Node.js is installed.
fn run(source: &str) -> Option<String> {
    if support::translation_only() {
        return None;
    }
    let mut child = Command::new("node")
        .arg("--input-type=module")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .ok()?;
    child
        .stdin
        .take()
        .expect("standard input")
        .write_all(source.as_bytes())
        .expect("write the program");
    let output = child.wait_with_output().expect("run node");
    assert_eq!(String::from_utf8_lossy(&output.stderr), "");
    Some(String::from_utf8(output.stdout).expect("UTF-8 output"))
}

/// The same meaning as the JavaScript source, and the same output when
/// Node.js is available.
fn assert_same_program(lifted: &str, original: &str) {
    assert_same_reference(lifted, original, "javascript");
}

fn assert_same_reference(lifted: &str, original: &str, language: &str) {
    let translator = Translator::new();
    let expected = translator.to_meta(original, language).unwrap();
    let actual = translator.to_meta(lifted, "javascript").unwrap();
    if let Some(difference) =
        universal_translator::translator::meaning_difference(&expected, &actual)
    {
        // Node can only compare JavaScript sources. Require structural
        // equivalence for references written in other languages.
        assert_eq!(language, "javascript", "{difference}\n{lifted}");
        if support::translation_only() {
            return;
        }
        // Lifting may spell an equivalent program differently, so the
        // printed output decides when Node.js can run both.
        let (Some(expected), Some(actual)) = (run(original), run(lifted)) else {
            panic!("{difference}\n{lifted}");
        };
        assert_eq!(actual, expected, "{lifted}");
    }
}

// Programs that use every condition and statement form lowering writes.
const CONDITIONS: &str = r#"function sign(value) {
  if (value < 0) {
    return -1;
  } else if (value === 0) {
    return 0;
  }
  return 1;
}

function report(value) {
  console.log(`value ${value}`);
}

let count = 0;
let index = -3;
while (index < 4 && !(index === 2 || count > 5)) {
  const small = index < 1 || index > 2;
  if ((index > -3 || count === 0) && small) {
    count += sign(index) + 2;
  }
  if (!(index > 0 && count !== 1)) {
    report(index * count);
  }
  index += 1;
}
for (let step = 0; step < 3; step++) {
  console.log(step);
}
console.log(`count ${count}, ${Math.trunc(count / 2)}, ${count % 3}`);
"#;

#[test]
fn reads_procedures_slots_comments_and_text() {
    let nasm = read_nasm(&golden("greatest-common-divisor", "nasm")).unwrap();
    assert_eq!(nasm.comments.len(), 1);
    assert_eq!(nasm.functions[0].name, "greatest_common_divisor");
    assert_eq!(
        nasm.functions[0].slot_names,
        ["first", "second", "remainder"]
    );
    assert_eq!(nasm.functions[0].parameter_count, 2);
    assert!(nasm.main.code.contains(&Instruction::PrintText(
        "The greatest common divisor of 1071 and 462 is ".into()
    )));
    let cil = read_cil(&golden("greatest-common-divisor", "cil")).unwrap();
    assert_eq!(cil.functions[0].name, "GreatestCommonDivisor");
    assert_eq!(cil.functions[0].code, nasm.functions[0].code);
    let jvm = read_jvm(&golden("greatest-common-divisor", "jvm")).unwrap();
    let operations = |code: &[Instruction]| -> Vec<std::mem::Discriminant<Instruction>> {
        code.iter().map(std::mem::discriminant).collect()
    };
    assert_eq!(operations(&jvm.main.code), operations(&cil.main.code));
}

#[test]
fn decodes_text_that_is_not_plain_ascii() {
    let source = "console.log(\"Привет, мир! ✓ \\\"quoted\\\"\");\n";
    for target in machine_target_ids() {
        let machine = translate(source, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        assert_eq!(translate(&lifted, "javascript", "javascript"), lifted);
        assert_eq!(
            lifted,
            translate(source, "javascript", "javascript"),
            "{target}"
        );
        if let Some(output) = run(&lifted) {
            assert_eq!(output, "Привет, мир! ✓ \"quoted\"\n");
        }
    }
}

#[test]
fn reports_code_it_does_not_recognize() {
    let translator = Translator::new();
    let error = translator
        .translate("ret", "nasm", "c", Mode::ContextDependent)
        .unwrap_err();
    assert!(error.to_string().contains("no entry point"), "{error}");
    let broken = golden("factorial", "jvm").replacen("lmul", "lshl", 1);
    let error = translator
        .translate(&broken, "jvm", "c", Mode::ContextDependent)
        .unwrap_err();
    assert!(
        error.to_string().contains("Cannot read jvm line \"lshl\""),
        "{error}"
    );
}

#[test]
fn translates_between_assembly_cil_and_jvm_bytecode() {
    let translator = Translator::new();
    for task in tasks() {
        let task = task.as_str();
        let (original, language) = source(task);
        for from in machine_target_ids() {
            let source = golden(task, from);
            // Lifting is independent of the destination. Keep a full
            // translate call for JavaScript and check every machine writer
            // on the same typed program, including target adaptation.
            let meta = translator.to_meta(&source, from).unwrap();
            for to in machine_target_ids() {
                let adapted = translator
                    .adapt(&meta, to, Some(from), Options::default())
                    .unwrap();
                assert_eq!(
                    translator.write_from(&adapted, to, Some(from)).unwrap(),
                    golden(task, to),
                    "{task}: {from} -> {to}"
                );
            }
            assert_same_reference(
                &translate(&source, from, "javascript"),
                &original,
                &language,
            );
        }
    }
}

#[test]
fn rebuilds_nested_conditions_loops_and_boolean_values() {
    let expected = run(&translate(CONDITIONS, "javascript", "javascript"));
    for target in machine_target_ids() {
        let machine = translate(CONDITIONS, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        assert_eq!(
            translate(&lifted, "javascript", target),
            machine,
            "{lifted}"
        );
        assert!(lifted.contains("while (index < 4 &&"), "{lifted}");
        assert!(
            lifted.contains("for (let step = 0; step < 3; step++)"),
            "{lifted}"
        );
        assert!(
            lifted.contains("const small = index < 1 || index > 2;"),
            "{lifted}"
        );
        if expected.is_some() {
            assert_eq!(run(&lifted), expected, "{lifted}");
        }
    }
}

#[test]
fn gives_the_lifted_program_readable_names_and_types() {
    let meta = Translator::new()
        .to_meta(&golden("factorial", "cil"), "cil")
        .unwrap();
    let factorial = &meta.nodes("functions")[0];
    assert_eq!(factorial.str("name"), Some("factorial"));
    let parameters = factorial.nodes("parameters");
    assert_eq!(parameters.len(), 1);
    assert_eq!(parameters[0].str("name"), Some("number"));
    assert_eq!(parameters[0].str("type"), Some("integer"));
    assert_eq!(factorial.str("returnType"), Some("integer"));
    let python = translate(&golden("greatest-common-divisor", "jvm"), "jvm", "python");
    assert!(python.contains("def greatest_common_divisor(first, second):"));
    assert!(python.contains("# Greatest common divisor in Python"));
}

#[test]
fn traces_every_pipeline_stage() {
    let stages = Arc::new(Mutex::new(Vec::new()));
    let seen = Arc::clone(&stages);
    let translator = Translator::new().with_trace(move |stage, tree| {
        if stage == "parsed" && tree.str("language") == Some("nasm") {
            assert!(tree.node("syntax").is_some());
        }
        seen.lock().unwrap().push(stage.to_owned());
    });
    translator
        .translate("print(1)\n", "python", "ruby", Mode::ContextDependent)
        .unwrap();
    translator
        .translate(
            &golden("factorial", "nasm"),
            "nasm",
            "python",
            Mode::ContextDependent,
        )
        .unwrap();
    assert_eq!(
        *stages.lock().unwrap(),
        [
            "parsed",
            "understood",
            "typed",
            "transformed",
            "adapted",
            "parsed",
            "lifted",
            "typed",
            "transformed",
            "adapted",
        ]
    );
}

#[test]
fn command_line_traces_with_the_trace_flag() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_universal-translator"))
        .args(["translate", "python", "ruby", "-", "--trace"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("start the command line");
    child
        .stdin
        .take()
        .expect("standard input")
        .write_all(b"print(1)\n")
        .expect("write the program");
    let output = child.wait_with_output().expect("run the command line");
    assert_eq!(String::from_utf8_lossy(&output.stdout), "puts 1\n");
    let errors = String::from_utf8_lossy(&output.stderr);
    let stages: Vec<&str> = errors
        .lines()
        .map(|line| {
            assert!(line.contains("] {"), "{line}");
            &line[1..line.find(']').expect("a stage")]
        })
        .collect();
    assert_eq!(
        stages,
        ["parsed", "understood", "typed", "transformed", "adapted"]
    );
}

#[test]
fn separates_machine_boolean_literals_from_adjacent_integer_slots() {
    let source = "let more = true;
let n = 0;
while (more) {
  more = false;
  n = 1;
}
if (!more) { console.log(n); }";
    for target in machine_target_ids() {
        let machine = translate(source, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        for expected in ["let more = true;", "more = false;", "let n = 0;", "n = 1;"] {
            assert!(lifted.contains(expected), "{target}: {lifted}");
        }
        assert_eq!(translate(&lifted, "javascript", target), machine);
    }
}

#[test]
fn rejects_invalid_literals_in_an_annotated_boolean_slot() {
    let machine = translate(
        "let ok = true; if (ok) { console.log(5); }",
        "javascript",
        "wat",
    );
    let invalid = machine.replacen("i64.const 1", "i64.const 2", 1);
    let error = Translator::new().to_meta(&invalid, "wat").unwrap_err();
    assert!(
        error
            .to_string()
            .contains("expected zero or one in a boolean slot")
    );
}

#[test]
fn distinguishes_case_and_unicode_names_in_machine_slots_and_calls() {
    let source = "function Δ(d, δ) {
  const dog = d;
  const Dog = δ;
  const DOG = 4;
  const utid_394 = 8;
  return dog + Dog + DOG + utid_394;
}
console.log(Δ(1, 2));";
    for target in machine_target_ids() {
        let machine = translate(source, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        for expected in ["function Δ(d, δ)", "dog + Dog + DOG", "Δ(1, 2)"] {
            assert!(lifted.contains(expected), "{target}: {lifted}");
        }
        assert_same_program(&lifted, source);
    }
}

#[test]
fn lifts_llvm_array_literals_in_call_argument_order() {
    let source = "function total(first, a, between, b) {
    return first + a[1] + between + b[0];
  }
  console.log(total(20, [3, 5], 4, [7]));";
    let machine = translate(source, "javascript", "llvm");
    let lifted = translate(&machine, "llvm", "javascript");
    assert!(lifted.contains("total(20, [3, 5], 4, [7])"), "{lifted}");
    assert_eq!(translate(&lifted, "javascript", "llvm"), machine);
}

#[test]
fn recovers_sibling_counting_loops_that_reuse_one_machine_slot() {
    let source = "let n = 0;
for (let i = 0; i < 2; i++) { n += i; }
n += 3;
for (let i = 1; i < 4; i++) { n += i; }
console.log(n);";
    for target in machine_target_ids() {
        let machine = translate(source, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        assert_eq!(lifted.matches("for (").count(), 2, "{lifted}");
        assert_same_program(&lifted, source);
    }
}

#[test]
fn recovers_a_reused_slot_for_a_fresh_loop_inside_a_branch() {
    let source = "let n = 0;
for (let i = 0; i < 2; i++) { n += i; }
for (let j = 1; j < 3; j++) {
  if (j === 0) { n += 7; } else if (j > 0) {
    for (let i = j; i < 4; i++) { n += i; }
  }
}
console.log(n);";
    for target in machine_target_ids() {
        let machine = translate(source, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        assert_eq!(lifted.matches("for (").count(), 3, "{lifted}");
        assert_same_program(&lifted, source);
    }
}

#[test]
fn keeps_the_counter_when_its_previous_or_final_value_is_read() {
    for (restart, output, condition) in [
        ("i + 1", "n", ""),
        ("0", "i", ""),
        ("i + 1", "n", "n"),
        ("0", "i", "n"),
        ("0", "i", "i"),
    ] {
        let mut repeat = format!("i = {restart}; while (i < 4) {{ n += i; i++; }}");
        if !condition.is_empty() {
            repeat = format!("if ({condition} > 0) {{ {repeat} }}");
        }
        let source = format!(
            "let n = 0;
let i = 0;
while (i < 2) {{ n += i; i++; }}
{repeat}
console.log({output});"
        );
        let machine = translate(&source, "javascript", "wat");
        let lifted = translate(&machine, "wat", "javascript");
        assert_eq!(lifted.matches("while (").count(), 2, "{lifted}");
        assert_same_program(&lifted, &source);
    }
}

#[test]
fn keeps_fresh_and_borrowed_array_results_distinct_in_machine_calls() {
    let source = "function make(a) {
  const out = new Array(a.length).fill(0);
  out[0] = a[0] + 1;
  return out;
}
function shift(a, d) {
  a[0] = a[0] + d;
  return a;
}
function test(data) {
  const x = make(data);
  const y = shift(x, 4);
  return x[0] + y[0] + data[0];
}
console.log(test([3]));";
    for target in machine_target_ids() {
        let machine = translate(source, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        assert_same_program(&lifted, source);
        assert_eq!(translate(&lifted, "javascript", target), machine);
    }
}
