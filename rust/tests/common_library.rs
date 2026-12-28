mod support;

use std::fs;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};

use universal_translator::formal::common_library::COMMON_LIBRARY_LANGUAGES;
use universal_translator::translator::{language_ids, machine_target_ids};
use universal_translator::{Mode, Options, Translator};

const PROGRAMS: [&str; 5] = [
    "hello-world",
    "factorial",
    "fizz-buzz",
    "greatest-common-divisor",
    "sum-of-squares",
];

fn read(name: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("examples/programs/{name}.js"));
    fs::read_to_string(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

fn translate(source: &str, from: &str, to: &str, common_library: bool) -> String {
    let options = Options {
        mode: Mode::ContextDependent,
        common_library,
        ..Default::default()
    };
    Translator::new()
        .translate_with(source, from, to, options)
        .unwrap_or_else(|error| panic!("{from} -> {to}: {error}"))
}

#[test]
fn standalone_runtime_compiles_with_the_native_runners_default_edition() {
    if support::translation_only() {
        return;
    }
    // The native examples invoke rustc directly. Cargo's edition does not
    // apply there, including to the single-argument form of panic!.
    let output = Command::new("rustc")
        .current_dir(env!("CARGO_MANIFEST_DIR"))
        .args([
            "-Dwarnings",
            "--crate-type=lib",
            "--emit=metadata=-",
            "common-library/common_library.rs",
        ])
        .stdout(Stdio::null())
        .output()
        .expect("compile the standalone Rust library");
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn replaces_prints_with_library_calls_and_imports_the_library() {
    let python = translate(&read("sum-of-squares"), "javascript", "python", true);
    assert!(
        python.contains("from common_library import write_text, write_integer, end_line"),
        "{python}"
    );
    assert!(python.contains("write_integer(limit)"), "{python}");
    let csharp = translate(&read("hello-world"), "javascript", "csharp", true);
    assert!(
        csharp.contains("CommonLibrary.PrintLine(\"Hello World!\");"),
        "{csharp}"
    );
}

#[test]
fn reads_library_calls_back_as_the_same_program_in_every_language() {
    for name in PROGRAMS {
        for language in COMMON_LIBRARY_LANGUAGES {
            let plain = translate(&read(name), "javascript", language, false);
            let via_library = translate(&read(name), "javascript", language, true);
            assert_eq!(
                translate(&via_library, language, "javascript", false),
                translate(&plain, language, "javascript", false),
                "{name} in {language}"
            );
        }
    }
}

#[test]
fn has_an_implementation_for_every_language() {
    let machine = machine_target_ids();
    let languages: Vec<&str> = language_ids()
        .into_iter()
        .filter(|id| !machine.contains(id))
        .collect();
    assert_eq!(languages, COMMON_LIBRARY_LANGUAGES);
}

#[test]
fn refuses_what_the_library_cannot_write_even_in_the_source_language() {
    let reason = "The common library writes a text or an integer; it has no write for a real";
    let source = read("temperature-conversion");
    let options = Options {
        mode: Mode::ContextDependent,
        common_library: true,
        ..Default::default()
    };
    let translator = Translator::new();
    for target in ["javascript", "python"] {
        let found = translator
            .unsupported_concepts(&source, "javascript", target, options)
            .unwrap();
        assert_eq!(
            found,
            vec![("real-printing".to_owned(), reason.to_owned())],
            "{target}"
        );
        let error = translator
            .translate_with(&source, "javascript", target, options)
            .unwrap_err();
        assert_eq!(
            error.to_string(),
            format!("{target} does not support real-printing: {reason}")
        );
    }
    let plain = Options {
        common_library: false,
        ..options
    };
    assert!(
        translator
            .unsupported_concepts(&source, "javascript", "python", plain)
            .unwrap()
            .is_empty()
    );
    assert!(
        translator
            .unsupported_concepts(&read("repeat-a-string"), "javascript", "python", options)
            .unwrap()
            .is_empty()
    );
}

#[test]
fn is_rejected_for_machine_targets() {
    let options = Options {
        mode: Mode::ContextDependent,
        common_library: true,
        ..Default::default()
    };
    let error = Translator::new()
        .translate_with(&read("hello-world"), "javascript", "nasm", options)
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("Machine targets have no common library"),
        "{error}"
    );
}

#[test]
fn is_available_from_the_command_line() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_universal-translator"))
        .args(["translate", "javascript", "ruby", "-", "--common-library"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .expect("start the command line");
    child
        .stdin
        .take()
        .expect("standard input")
        .write_all(b"console.log(\"Hi\");\n")
        .expect("write the program");
    let output = child.wait_with_output().expect("run the command line");
    assert!(output.status.success());
    let output = String::from_utf8_lossy(&output.stdout);
    assert!(
        output.contains("require_relative \"common_library\""),
        "{output}"
    );
    assert!(output.contains("print_line(\"Hi\")"), "{output}");
}

#[test]
fn registry_collection_targets_preserve_operations() {
    let targets: serde_json::Value =
        serde_json::from_str(include_str!("../../data/collection-targets.json")).unwrap();
    let translator = Translator::new();
    for task in [
        "stack",
        "queue-definition",
        "associative-array-creation",
        "associative-array-iteration",
        "collections/stack-in-branch",
        "collections/empty-collections",
    ] {
        let source = read(task);
        for target in targets
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .chain(["javascript@es5", "python@2"])
        {
            let result = universal_translator::check_equivalence(
                &translator,
                (&source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap_or_else(|error| panic!("{task} through {target}: {error}"));
            assert!(
                result.equivalent,
                "{task} through {target}: {:?}",
                result.differences
            );
        }
    }
}

#[test]
fn instance_state_and_dynamic_dispatch_round_trip() {
    let targets: serde_json::Value =
        serde_json::from_str(include_str!("../../data/object-targets.json")).unwrap();
    let translator = Translator::new();
    for task in ["classes", "polymorphism"] {
        let source = read(&format!("objects-and-concurrency/{task}"));
        for target in targets
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .chain(["python@2"])
            .chain(machine_target_ids())
        {
            let result = universal_translator::check_equivalence(
                &translator,
                (&source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap_or_else(|error| panic!("{task} through {target}: {error}"));
            assert!(
                result.equivalent,
                "{task} through {target}: {:?}",
                result.differences
            );
        }
    }
}

#[test]
fn csharp_rejects_members_named_after_their_enclosing_class() {
    let translator = Translator::new();
    for source in [
        "class Counter { Counter() { return 1; } } const c = new Counter(); console.log(c.Counter());",
        "class Counter { constructor(value) { this.Counter = value; } read() { return this.Counter; } } const c = new Counter(1); console.log(c.read());",
    ] {
        let issues = translator
            .unsupported_concepts(source, "javascript", "csharp", Options::default())
            .unwrap();
        assert_eq!(issues[0].0, "object-methods");
        assert!(issues[0].1.contains("enclosing class"));
        assert!(
            translator
                .translate(source, "javascript", "csharp", Mode::ContextDependent)
                .unwrap_err()
                .to_string()
                .contains("enclosing class")
        );
    }
}

#[test]
fn wide_collection_reads_select_matching_native_widths() {
    for (task, narrow, camel) in [
        ("associative-array-creation", "map_get", "mapGet"),
        ("stack", "stack_pop", "stackPop"),
        ("queue-definition", "queue_dequeue", "queueDequeue"),
    ] {
        let source = read(task).replace(", 2);", ", 4294967296);");
        let t = Translator::new();
        for target in ["c", "objc", "java", "java@5", "java@1.4"] {
            let result = universal_translator::check_equivalence(
                &t,
                (&source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            let expected = if target == "c" {
                format!("{narrow}_wide(")
            } else {
                format!("{camel}Wide(")
            };
            assert!(
                result.translation.contains(&expected),
                "{target}: {}",
                result.translation
            );
            assert!(result.equivalent, "{target}: {task}");
        }
    }
}

#[test]
fn system_operations_round_trip() {
    let translator = Translator::new();
    for source in [
        include_str!("../../examples/programs/objects-and-concurrency/concurrent-computing.py"),
        include_str!("../../examples/programs/objects-and-concurrency/sockets.py"),
    ] {
        for target in machine_target_ids().into_iter().chain([
            "swift", "d", "nim", "dart", "ada", "pascal", "zig", "lean", "rocq",
        ]) {
            let result = universal_translator::check_equivalence(
                &translator,
                (source, "python"),
                (None, target),
                Options::default(),
            )
            .unwrap_or_else(|error| panic!("{target}: {error}"));
            assert!(result.equivalent, "{target}: {:?}", result.differences);
        }
    }
}
