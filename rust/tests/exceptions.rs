mod support;

use std::process::Command;
use universal_translator::formal::{languages::language_syntax, parser::parse_program};
use universal_translator::{Mode, Options, Translator, check_equivalence};

const SOURCE: &str = include_str!("../../examples/translation/exceptions.cpp");

#[test]
fn reads_java_qualified_throws_lists_and_local_byte_arrays() {
    let source = "class Main {
      static void main(String[] args)
          throws java.io.IOException,
                 InterruptedException {
        byte[] contents = readBytes();
      }
    }";
    let java = language_syntax("java").unwrap();
    let program = parse_program(source, &java).unwrap();
    let method = program.nodes("items")[0].nodes("items")[0];
    assert_eq!(method.str("name"), Some("main"));
    let contents = method.node("body").unwrap().nodes("statements")[0];
    assert!(contents.is("Declaration"));
    assert_eq!(contents.str("type"), Some("source:byte [ ]"));
    assert_eq!(
        contents.node("value").unwrap().str("callee"),
        Some("readBytes")
    );
    assert!(parse_program(&source.replace("InterruptedException {", "{"), &java).is_err());
}

fn execute(source: &str, target: &str) -> i32 {
    let (command, flag) = if target == "python" {
        ("python3", "-c")
    } else {
        ("node", "-e")
    };
    let result = Command::new(command)
        .args([flag, source])
        .output()
        .expect("runtime available");
    assert!(
        result.stderr.is_empty(),
        "{}\n{source}",
        String::from_utf8_lossy(&result.stderr)
    );
    result.status.code().expect("normal exit")
}

#[test]
fn cpp_try_typed_catch_and_throw_keep_explicit_boundaries() {
    let translator = Translator::new();
    let meta = translator.to_meta(SOURCE, "cpp").unwrap();
    let attempt = meta.node("main").unwrap().nodes("statements")[0];
    assert!(attempt.is("Try"));
    let thrown = attempt.node("body").unwrap().nodes("statements")[1];
    assert!(thrown.is("Throw"));
    assert_eq!(thrown.node("value").unwrap().number("value"), Some(8.0));
    assert_eq!(attempt.nodes("handlers")[0].str("type"), Some("integer"));
    assert_eq!(translator.detect_language(SOURCE, 5)[0].id, "cpp");
}

#[test]
fn translated_cpp_exceptions_keep_the_exit_status() {
    let translator = Translator::new();
    for source in [
        SOURCE,
        "int main() { try { throw 8; } catch (double realError) { return 3; } catch (int caughtError) { return caughtError; } }",
        "int main() { try { try { throw 8; } catch (...) { throw; } } catch (int e) { return e; } }",
    ] {
        for target in ["python", "javascript"] {
            let translation = translator
                .translate(source, "cpp", target, Mode::default())
                .unwrap();
            assert!(!translation.trim().is_empty(), "{target}");
            if !support::translation_only() {
                assert_eq!(execute(&translation, target), 8, "{target}\n{translation}");
            }
        }
    }
}

#[test]
fn c_lowers_a_local_cpp_integer_throw_and_catch_to_control_flow() {
    let result = Translator::new()
        .translate(SOURCE, "cpp", "c", Mode::default())
        .unwrap();
    assert!(result.contains("goto _ut_dispatch"), "{result}");
    assert!(result.contains("int e = _ut_payload"), "{result}");
}

#[test]
fn dispatches_local_cpp_integer_handlers_on_targets_without_native_catches() {
    let translator = Translator::new();
    let nested = "int main(){try{try{throw 8;}catch(...){throw;}}catch(double x){return 2;}catch(int e){return e;}}";
    for source in [SOURCE, nested] {
        for (target, emitted) in [
            ("rust", "std::process::exit(8)"),
            ("go", "import \"os\""),
            ("ada", "with Ada.Command_Line;"),
            ("agda", "executeStatus (next (yield (integer (pos 8)))"),
            ("zig", "pub fn main() u8"),
            ("lean", "def main : IO UInt32"),
            ("kova", "fn main() u8"),
            ("java", "System.exit(8)"),
            ("wat", "i64.const 8"),
            ("jvm", "ldc2_w 8"),
        ] {
            let check = check_equivalence(
                &translator,
                (source, "cpp"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(
                check.translation.contains(emitted),
                "{target}: {}",
                check.translation
            );
            assert!(check.equivalent, "{target}");
        }
    }
    let function = "int take(){try{throw 18;}catch(int e){return e;}} int main(){return 0;}";
    assert!(
        translator
            .translate(function, "cpp", "rust", Mode::default())
            .unwrap()
            .contains("return 18;")
    );
    let go = translator
        .translate(SOURCE, "cpp", "go", Mode::default())
        .unwrap();
    assert!(go.contains("os.Exit(8)"));
    let changed = go.replace("Exit(8)", "Exit(9)");
    assert!(
        !check_equivalence(
            &translator,
            (SOURCE, "cpp"),
            (Some(&changed), "go"),
            Options::default()
        )
        .unwrap()
        .equivalent
    );
    for invalid in [
        SOURCE.replace("throw 8;", "throw 256;"),
        SOURCE.replace("int i = 0;", "notify();"),
        SOURCE.replace("catch (int e)", "catch (double e)"),
        SOURCE.replace("throw 8;", "throw 010;"),
        SOURCE.replace("return e;", "throw;"),
    ] {
        assert!(
            translator
                .translate(&invalid, "cpp", "rust", Mode::default())
                .is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn c_rejects_exception_paths_that_need_a_different_type_or_unwinding() {
    let translator = Translator::new();
    for (source, message) in [
        (
            SOURCE.replace("throw 8;", "throw 010;"),
            "portable C++ int literal",
        ),
        (
            SOURCE.replace("throw 8;", "throw 40000;"),
            "portable C++ int literal",
        ),
        (
            SOURCE.replace("catch (int e)", "catch (int &e)"),
            "known C++ catch type",
        ),
        (
            SOURCE.replace("throw 8;", "unknown(); throw 8;"),
            "cannot unwind Call",
        ),
        (
            SOURCE.replace("catch (int e)", "catch (double e)"),
            "local matching handler",
        ),
    ] {
        let error = translator
            .translate(&source, "cpp", "c", Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains(message), "{source}\n{error}");
    }
}

#[test]
fn exception_names_preserve_user_bindings() {
    let source = "int main() { int _ut_error0 = 5; try { throw 8; } catch(int e) { return _ut_error0 + e; } }";
    let translation = Translator::new()
        .translate(source, "cpp", "python", Mode::default())
        .unwrap();
    assert!(!translation.trim().is_empty());
    if !support::translation_only() {
        assert_eq!(execute(&translation, "python"), 13);
    }
}

#[test]
fn finally_runs_before_a_function_returns() {
    let source = "function result() { try { return 8; } finally { console.log(1); } } console.log(result());";
    for target in ["python", "javascript"] {
        let translation = Translator::new()
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(!translation.trim().is_empty(), "{target}");
        if support::translation_only() {
            continue;
        }
        let (command, flag) = if target == "python" {
            ("python3", "-c")
        } else {
            ("node", "-e")
        };
        let result = Command::new(command)
            .args([flag, &translation])
            .output()
            .unwrap();
        assert!(
            result.status.success(),
            "{translation}\n{}",
            String::from_utf8_lossy(&result.stderr)
        );
        assert_eq!(String::from_utf8_lossy(&result.stdout), "1\n8\n");
    }
}

#[test]
fn separates_entry_returns_from_returns_in_a_nested_callable() {
    let translator = Translator::new();
    let local = "const n = (() => {if(flag){return 1;}else{return 3;}})(); console.log(n);";
    let main = "int main(){if(1>0){return 8;}}";
    for to in ["javascript", "typescript"] {
        let nested = translator
            .translate(local, "javascript", to, Mode::default())
            .unwrap();
        assert!(!nested.contains("process.exit("));
        assert!(nested.contains("return 3;"));
        let entry = translator
            .translate(main, "cpp", to, Mode::default())
            .unwrap();
        assert!(entry.contains("process.exit("));
    }
}

#[test]
fn keeps_input_guards_and_the_original_payload_across_a_cpp_rethrow() {
    let translator = Translator::new();
    let input = include_str!("../../examples/translation/exceptions-control.cpp");
    let meta = translator.to_meta(input, "cpp").unwrap();
    let cpp = translator
        .from_meta(&meta, "cpp", None, Mode::default())
        .unwrap();
    assert!(cpp.contains("catch (long ignored)"), "{cpp}");
    for target in ["python", "javascript", "typescript"] {
        let code = translator
            .translate(input, "cpp", target, Mode::default())
            .unwrap();
        assert!(code.contains("\"cpp:long\""), "{target}\n{code}");
        if !support::translation_only() && target != "typescript" {
            assert_eq!(execute(&code, target), 42, "{target}\n{code}");
        }
    }
    for to in [
        "rust", "go", "wat", "jvm", "bash", "ada", "lean", "java", "elixir", "zig",
    ] {
        let check =
            check_equivalence(&translator, (input, "cpp"), (None, to), Options::default()).unwrap();
        assert!(check.equivalent, "{to}");
    }
    let rust = translator
        .translate(input, "cpp", "rust", Mode::default())
        .unwrap();
    for expected in [
        "if ut_payload0 == 0",
        "return 4;",
        "if ut_payload0 == 1",
        "return 10;",
        "return 14;",
        "std::process::exit(42)",
    ] {
        assert!(rust.contains(expected), "{rust}");
    }
    let changed = input.replace("throw;", "return caught;");
    assert!(
        translator
            .translate(&changed, "cpp", "rust", Mode::default())
            .unwrap()
            .contains("return 9;")
    );
    for invalid in [
        input.replace("caught = 9;", "notify();"),
        input.replace("caught = 9;", "_ut_raised0 = 9;"),
        input.replace("value + _ut_raised0", "value + 32767"),
        input.replace("throw 6;", "throw 6.0;"),
    ] {
        assert!(
            translator
                .translate(&invalid, "cpp", "rust", Mode::default())
                .is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn keeps_local_integer_guards_in_both_arms_and_resolves_octal_initializers() {
    let code = "int f(int p){int a=010;try{if(p<0){throw 7;}else{throw 8;}}catch(int x){return a*x;}} int main(){return 0;}";
    let rust = Translator::new()
        .translate(code, "cpp", "rust", Mode::default())
        .unwrap();
    assert!(rust.contains("return 56;"), "{rust}");
    assert!(rust.contains("return 64;"), "{rust}");
}
