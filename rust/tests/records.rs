use universal_translator::meta::same_meaning;
use universal_translator::meta::tree::rewrite;
use universal_translator::{
    FragmentKind, Mode, Options, Translator, parse_fragment, translate_fragment,
};

const POINT: &str = include_str!("../../examples/translation/point-class.txt");
const POINT_INSTANCES: &str = include_str!("../../examples/translation/point-instances.txt");
const PAIR: &str = r#"pub struct Pair<A, B> {
    pub letter: A,
    pub count: B,
}

impl<X, Y> Pair<Y, X> {
    // Assign both values.
    pub fn new(count: X, character: Y) -> Self {
        Self { count, letter: character }
    }
}
"#;

fn translate(source: &str, from: &str, to: &str) -> String {
    translate_fragment(source, from, to, Options::default()).unwrap()
}

#[test]
fn carries_named_field_sorts_and_mutations_through_whole_programs_and_meta() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/collections/record-write.js");
    let original = translator.to_meta(source, "javascript").unwrap();
    let definition = original.nodes("definitions")[0];
    let fields = definition.nodes("fields");
    assert_eq!(fields[0].str("name"), Some("x"));
    assert_eq!(fields[0].str("type"), Some("integer"));
    assert_eq!(fields[1].str("name"), Some("y"));
    assert_eq!(fields[1].str("type"), Some("integer"));
    assert!(
        original
            .node("main")
            .unwrap()
            .nodes("statements")
            .iter()
            .any(|statement| statement.is("RecordFieldWrite"))
    );
    let authored = rewrite(original.clone(), |mut node| {
        node.remove("elementsAssigned");
        node
    });
    let rust = translator
        .from_meta(&authored, "rust", None, Mode::default())
        .unwrap();
    assert!(rust.contains("pub x: i64"), "{rust}");
    assert!(rust.contains("let mut point"), "{rust}");
    assert!(rust.contains("point.x = point.x + 8;"), "{rust}");
    assert!(same_meaning(
        &original,
        &translator.to_meta(&rust, "rust").unwrap()
    ));
    let library_rust = translator
        .from_meta_with(
            &authored,
            "rust",
            None,
            Options {
                common_library: true,
                ..Options::default()
            },
        )
        .unwrap();
    assert!(library_rust.contains("write_integer(point.x);"));
    assert!(same_meaning(
        &original,
        &translator.to_meta(&library_rust, "rust").unwrap()
    ));
    for target in [
        "bash",
        "rocq",
        "nasm",
        "javascript@es5",
        "wat",
        "english",
        "ruby",
    ] {
        let reported = translator
            .unsupported_concepts(source, "javascript", target, Options::default())
            .unwrap();
        assert!(reported.is_empty(), "{target}: {reported:?}");
        let result = universal_translator::check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{target}: {:?}", result.differences);
        let standalone = translator
            .unsupported_concepts(POINT, "javascript", target, Options::default())
            .unwrap();
        assert_eq!(standalone[0].0, "record");
    }
}

#[test]
fn round_trips_a_class_constructor_through_rust_and_meta() {
    let original = parse_fragment(POINT, "javascript").unwrap();
    assert_eq!(original.kind, FragmentKind::Definitions);
    let definitions = original.program.nodes("definitions");
    let fields = definitions[0].nodes("fields");
    assert_eq!(fields[0].str("name"), Some("x"));
    assert_eq!(fields[0].str("parameter"), Some("horizontal"));
    assert_eq!(fields[1].str("name"), Some("y"));
    assert_eq!(fields[1].str("parameter"), Some("vertical"));
    let rust = translate(POINT, "javascript", "rust");
    assert!(rust.contains("pub struct Point<Field0, Field1>"));
    assert!(rust.contains("pub fn new(horizontal: Field0, vertical: Field1)"));
    assert!(!rust.contains("fn main"));
    let recovered = parse_fragment(&rust, "rust").unwrap();
    assert_eq!(recovered.kind, FragmentKind::Definitions);
    assert!(same_meaning(&original.program, &recovered.program));
    let javascript = translate(&rust, "rust", "javascript");
    assert!(same_meaning(
        &original.program,
        &parse_fragment(&javascript, "javascript").unwrap().program
    ));
}

#[test]
fn maps_rust_generic_arguments_to_constructor_bindings_and_keeps_comments() {
    let javascript = translate(PAIR, "rust", "javascript");
    assert!(javascript.contains("// Assign both values."));
    assert!(javascript.contains("constructor(count, character)"));
    assert!(javascript.contains("this.letter = character;"));
    let rust = translate(&javascript, "javascript", "rust");
    assert!(same_meaning(
        &parse_fragment(PAIR, "rust").unwrap().program,
        &parse_fragment(&rust, "rust").unwrap().program
    ));
}

#[test]
fn round_trips_multiple_records_including_an_empty_constructor() {
    let source = format!("// Empty record.\nclass Empty {{ constructor() {{}} }}\n\n{POINT}");
    let rust = translate(&source, "javascript", "rust");
    let javascript = translate(&rust, "rust", "javascript");
    assert!(javascript.contains("// Empty record."));
    assert!(javascript.contains("constructor()"));
    assert_eq!(
        parse_fragment(&javascript, "javascript")
            .unwrap()
            .program
            .nodes("definitions")
            .len(),
        2
    );
}

#[test]
fn rejects_constructor_effects_and_targets_outside_supported_class_syntax() {
    let options = Options::default();
    for source in [
        "class SideEffect { constructor(x) { console.log(x); this.x = x; } }",
        "class Duplicate { constructor(x, y) { this.x = x; this.y = x; } }",
        "class Prototype { constructor(x) { this.__proto__ = x; } }",
    ] {
        assert!(translate_fragment(source, "javascript", "rust", options).is_err());
    }
    assert!(translate_fragment(POINT, "javascript", "javascript@es5", options).is_err());
    assert!(translate_fragment(POINT, "javascript@es5", "rust", options).is_err());
    let python = translate(POINT, "javascript", "python");
    assert!(same_meaning(
        &parse_fragment(POINT, "javascript").unwrap().program,
        &parse_fragment(&python, "python").unwrap().program
    ));
    assert!(
        translate_fragment(
            &POINT.replace("this.x", "this.__x"),
            "javascript",
            "python",
            options
        )
        .is_err()
    );
}

#[test]
fn round_trips_a_program_constructing_different_instances_and_reading_fields() {
    let original = parse_fragment(POINT_INSTANCES, "javascript").unwrap();
    assert_eq!(original.kind, FragmentKind::Program);
    let statements: Vec<_> = original
        .program
        .node("main")
        .unwrap()
        .nodes("statements")
        .into_iter()
        .filter(|statement| !statement.is("Blank"))
        .collect();
    assert!(
        statements[0]
            .node("value")
            .unwrap()
            .is("RecordConstruction")
    );
    assert!(statements[2].node("value").unwrap().is("RecordFieldRead"));
    assert_eq!(statements[2].str("type"), Some("integer"));
    let rust = translate(POINT_INSTANCES, "javascript", "rust");
    assert!(rust.contains("let first_point = Point::new(-8 as i64, 6 as i64);"));
    assert!(rust.contains("let horizontal: i64 = first_point.x;"));
    let reread = parse_fragment(&rust, "rust").unwrap();
    assert!(same_meaning(&original.program, &reread.program));
    let javascript = translate(&rust, "rust", "javascript");
    assert!(javascript.contains("const horizontal = firstPoint.x;"));
    let recovered = parse_fragment(&javascript, "javascript").unwrap();
    assert!(same_meaning(&original.program, &recovered.program));
}

#[test]
fn rejects_aliases_sort_changing_writes_unknown_fields_and_forward_class_references() {
    const BINDING: &str = "const p = new Point(2, 3);";
    let unsupported = [
        format!("{POINT}\n{BINDING}\nconst alias = p;"),
        format!("{POINT}\n{BINDING}\np.x = \"invalid\";"),
        format!("{POINT}\n{BINDING}\nconsole.log(p.unknown);"),
        format!("{BINDING}\n{POINT}"),
        format!("{POINT}\nconst p = new Point(-0, 3);"),
        format!("{POINT}\nconst p = new Point(2147483648, 3);"),
        format!("{POINT}\nconst p = new Point(2);"),
        format!("{POINT}\nconst console = new Point(2, 3);"),
        format!("{POINT}\nconst p = new Point('%s', 'value'); console.log(p.x, p.y);"),
        format!("{POINT}\nconst p = new Point('\\x25s', 'value'); console.log(p.x);"),
    ];
    for source in unsupported {
        let result = translate_fragment(&source, "javascript", "rust", Options::default());
        assert!(result.is_err(), "{source} unexpectedly produced {result:?}");
    }
}

#[test]
fn rejects_rust_narrowing_casts_boolean_casts_and_custom_formatting() {
    let record = translate(POINT, "javascript", "rust");
    for (argument, format) in [("270 as u8", "{}"), ("true as i64", "{}"), ("2", "{:?}")] {
        let source = format!(
            "{record}\nfn main() {{ let p = Point::new({argument}, 3); println!(\"{format}\", p.x); }}"
        );
        let result = translate_fragment(&source, "rust", "javascript", Options::default());
        assert!(result.is_err(), "{source} unexpectedly produced {result:?}");
    }
}

#[test]
fn typescript_record_constructors_preserve_sorts_and_field_updates() {
    let translator = Translator::new();
    for (source, language, field, wrong) in [
        (
            include_str!("../../examples/programs/collections/record-write.js"),
            "javascript",
            "declare x: number;",
            "declare x: string;",
        ),
        (
            include_str!("../../examples/programs/collections/record-sorts.rs"),
            "rust",
            "declare enabled: boolean;",
            "declare enabled: string;",
        ),
    ] {
        let expected = translator.to_meta(source, language).unwrap();
        let output = translator
            .translate(source, language, "typescript", Mode::default())
            .unwrap();
        assert!(output.contains(field));
        assert!(same_meaning(
            &expected,
            &translator.to_meta(&output, "typescript").unwrap()
        ));
        assert!(
            translator
                .to_meta(&output.replace(field, wrong), "typescript")
                .is_err()
        );
    }
    let source = format!("class Empty {{ // init\nconstructor() {{}} }}\n{POINT}");
    let output = translator
        .translate(&source, "javascript", "typescript", Mode::default())
        .unwrap();
    assert!(output.contains("declare x: unknown;"));
    assert!(same_meaning(
        &translator.to_meta(&source, "javascript").unwrap(),
        &translator.to_meta(&output, "typescript").unwrap()
    ));
}

#[test]
fn python_record_constructors_preserve_writes_and_printed_fields() {
    let translator = Translator::new();
    for (source, language) in [
        (
            include_str!("../../examples/programs/collections/record-write.js"),
            "javascript",
        ),
        (
            include_str!("../../examples/programs/collections/record-sorts.rs"),
            "rust",
        ),
    ] {
        let expected = translator.to_meta(source, language).unwrap();
        for target in [
            "python",
            "python@3",
            "python@3.13",
            "python@3.12",
            "python@3.5",
            "python@2",
        ] {
            let output = translator
                .translate(source, language, target, Mode::default())
                .unwrap();
            assert!(output.contains("def __init__(self, "), "{output}");
            if language == "rust" {
                assert!(output.contains("setting.enabled = False"), "{output}");
                assert!(output.contains("str(setting.enabled).lower()"), "{output}");
                if target == "python" {
                    let capitalized =
                        output.replace("str(setting.enabled).lower()", "setting.enabled");
                    assert!(
                        translator
                            .translate(&capitalized, target, "rust", Mode::default())
                            .is_err()
                    );
                }
            }
            assert!(
                same_meaning(&expected, &translator.to_meta(&output, target).unwrap()),
                "{target}: {output}"
            );
        }
    }
}

#[test]
fn separates_reordered_constructor_bindings_from_python_text_conversion() {
    use universal_translator::check_equivalence;
    let source = include_str!("../../examples/translation/record-binding.txt");
    let translator = Translator::new();
    for to in ["python", "python@3.5", "python@2"] {
        let result = check_equivalence(
            &translator,
            (source, "rust"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let output = result.translation;
        assert!(output.contains("str_ = Lamp(2, True)"), "{output}");
        assert!(output.contains("str(str_.enabled).lower()"), "{output}");
    }
}

#[test]
fn refuses_a_record_type_that_would_shadow_python_text_conversion() {
    let source = "class str { constructor(x) { this.x = x; } } const value = new str(true); console.log(value.x);";
    let error = Translator::new()
        .translate(source, "javascript", "python", Mode::default())
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("A Python record named str would hide text conversion")
    );
}

#[test]
fn dynamic_records_preserve_record_mutations_and_reordered_constructor_arguments() {
    let translator = Translator::new();
    for (source, language, variable) in [
        (
            include_str!("../../examples/programs/collections/record-write.js"),
            "javascript",
            "point",
        ),
        (
            include_str!("../../examples/programs/collections/record-sorts.rs"),
            "rust",
            "setting",
        ),
        (
            include_str!("../../examples/translation/record-binding.txt"),
            "rust",
            "str",
        ),
    ] {
        let original = translator.to_meta(source, language).unwrap();
        for (target, declaration) in [
            ("csharp", "var"),
            ("csharp@5", "var"),
            ("dart", "final"),
            ("groovy", "def"),
        ] {
            let output = translator
                .translate(source, language, target, Mode::default())
                .unwrap();
            assert!(
                output.contains(&format!("{declaration} {variable} = new ")),
                "{output}"
            );
            assert!(
                same_meaning(&original, &translator.to_meta(&output, target).unwrap()),
                "{output}"
            );
        }
    }
}

#[test]
fn dynamic_records_reject_broken_record_bindings_and_writes() {
    let translator = Translator::new();
    let source = format!("{POINT}\nconst p = new Point(1, 2); p.x = 9; console.log(p.x);");
    for target in ["csharp", "csharp@5", "dart", "groovy"] {
        let output = translator
            .translate(&source, "javascript", target, Mode::default())
            .unwrap();
        if target.starts_with("csharp") {
            assert!(output.contains("new Point(1L, 2L)"));
            assert!(output.contains("p.x = 9L;"));
        }
        for changed in [
            output.replace("this.y = vertical", "this.y = horizontal"),
            output.replace(" x;", " z;"),
            output.replace(
                if target.starts_with("csharp") {
                    "p.x = 9L"
                } else {
                    "p.x = 9"
                },
                "p.x = true",
            ),
        ] {
            assert!(
                translator
                    .translate(&changed, target, "rust", Mode::default())
                    .is_err(),
                "{changed}"
            );
        }
    }
}

#[test]
fn keeps_output_procedures_callable_when_a_record_uses_their_name() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    for (to, name) in [("dart", "print"), ("groovy", "println")] {
        let source = format!("{POINT}\nconst {name} = new Point(1, 2); console.log({name}.x);");
        let result = check_equivalence(
            &translator,
            (&source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(result.translation.contains(&format!("{name}({name}_.x)")));
    }
}

#[test]
fn guards_csharp_record_output_conversions_and_class_names() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/collections/record-sorts.rs");
    let output = translator
        .translate(source, "rust", "csharp", Mode::default())
        .unwrap();
    for changed in [
        output.replace(".ToLowerInvariant()", ""),
        output.replace("InvariantCulture", "CurrentCulture"),
    ] {
        assert_ne!(output, changed);
        assert!(
            translator
                .translate(&changed, "csharp", "rust", Mode::default())
                .is_err()
        );
    }
    for name in ["System", "Program", "Main", "x"] {
        assert!(
            translator
                .translate(
                    &POINT.replace("Point", name),
                    "javascript",
                    "csharp",
                    Mode::default()
                )
                .is_err()
        );
    }
}

#[test]
fn scalar_record_stores_are_checked_against_actual_translated_values() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/collections/record-sorts.rs");
    for target in ["english", "wat", "c", "ruby"] {
        let result = check_equivalence(
            &translator,
            (source, "rust"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{target}: {:?}", result.differences);
    }
    let output = translator
        .translate(source, "rust", "english", Mode::default())
        .unwrap();
    assert!(!output.contains("north"));
    assert!(output.contains("false"));
    let changed = output.replace("false", "true");
    assert!(
        !check_equivalence(
            &translator,
            (source, "rust"),
            (Some(&changed), "english"),
            Options::default()
        )
        .unwrap()
        .equivalent
    );
    assert_eq!(
        translator
            .unsupported_concepts(source, "rust", "bash", Options::default())
            .unwrap()[0]
            .0,
        "real-number"
    );
}

#[test]
fn scalar_replacement_preserves_earlier_reads_copies_and_overwritten_arithmetic() {
    let translator = Translator::new();
    let source = format!(
        "{POINT}\nconst p=new Point(1,2); console.log(p.x); p.y=p.x; p.x=p.x+8; p.x=7; console.log(p.y,p.x);"
    );
    let output = universal_translator::check_equivalence(
        &translator,
        (&source, "javascript"),
        (None, "javascript@es5"),
        Options::default(),
    )
    .unwrap();
    assert!(output.equivalent, "{:?}", output.differences);
    assert!(output.translation.contains("pY = pX;"));
    assert!(output.translation.contains("pX += 8;"));
    for tail in [
        "console.log(p);",
        "const alias = p;console.log(alias.x);",
        "console.log(q.x);",
    ] {
        let invalid = format!("{POINT}\nconst p = new Point(1,2); {tail}");
        assert!(
            translator
                .translate(&invalid, "javascript", "ruby", Mode::default())
                .is_err()
        );
    }
}
