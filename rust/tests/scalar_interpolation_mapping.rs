use universal_translator::{ByteRange, Mode, Options, TextLayout, Translator};

fn references(text: &str) -> Vec<ByteRange> {
    text.match_indices("alpha")
        .skip(1)
        .map(|(start, name)| ByteRange {
            start,
            end: start + name.len(),
        })
        .collect()
}

#[test]
fn repeated_arguments_in_blood_and_kova_output_fields() {
    let translator = Translator::new();
    let source = "function delta(a, b) { return a - b; }\n\
        const label = \"🍀é\";\n\
        const alpha = 17;\n\
        console.log(delta(alpha, alpha));\n\
        console.log(alpha - alpha);\n";
    for language in ["blood", "kova"] {
        let options = || Options {
            layout: TextLayout::Target,
            ..Options::default()
        };
        let emitted = translator
            .translate_partial(source, "javascript", language, options(), false)
            .unwrap();
        let input = emitted.text.replace('\n', "\r\n");
        let result = translator
            .translate_partial(&input, language, "javascript", options(), false)
            .unwrap();
        assert!(result.complete);
        let before = references(&input);
        let after = references(&result.text);
        assert_eq!(before.len(), 4);
        assert_eq!(after.len(), 4);
        for (origin, target) in before.into_iter().zip(after) {
            let matches = result
                .region_map
                .iter()
                .filter(|pair| pair.source == origin)
                .map(|pair| pair.target)
                .collect::<Vec<_>>();
            assert_eq!(matches, [target], "{language}");
        }
    }
}

#[test]
fn projects_embedded_names_after_unicode_prefixes_and_triple_quotes() {
    let translator = Translator::new();
    for (language, input) in [
        (
            "javascript",
            "const alpha = 17;\r\nconsole.log(String.raw`🍀${alpha}.${alpha}`);\r\n",
        ),
        (
            "typescript",
            "const alpha = 17;\r\nconsole.log(String.raw`🍀\r\n${alpha}.\r\n${alpha}`);\r\n",
        ),
        (
            "nim",
            "import std/strformat\nlet alpha = 17\necho fmt(\"🍀\\n{alpha}.\\t{alpha}\")\n",
        ),
        (
            "nim",
            "import std/strformat\nlet alpha = 17\necho fmt\"🍀\"\"{alpha}\"\"{alpha}\"\n",
        ),
        (
            "nim",
            "import std/strformat\nlet alpha = 17\necho fmt(\"🍀{Pick(\\\"\\\\}\\\", alpha)}.{alpha}\")\n",
        ),
        (
            "python",
            "alpha = 17\r\nprint(f\"\"\"🍀{alpha}.{alpha}\"\"\")\r\n",
        ),
    ] {
        let result = translator
            .translate_partial(
                input,
                language,
                "javascript",
                Options {
                    layout: TextLayout::Target,
                    ..Options::default()
                },
                false,
            )
            .unwrap();
        assert!(result.complete);
        let targets = references(&result.text);
        assert_eq!(targets.len(), 2);
        for (i, source) in references(input).into_iter().enumerate() {
            let matches = result
                .region_map
                .iter()
                .filter(|pair| pair.source == source)
                .map(|pair| pair.target)
                .collect::<Vec<_>>();
            assert_eq!(matches, [targets[i]], "{language}");
        }
    }
}

#[test]
fn preserves_conversion_to_text_in_single_arithmetic_field() {
    let translator = Translator::new();
    let source = "const h = 36;\n\
        let seat = \"Chum\";\n\
        if (h % 20 !== 0) seat = `${h % 20}`;\n\
        console.log(seat);\n";
    for language in ["bash", "rocq"] {
        let result = translator
            .translate(source, "javascript", language, Mode::default())
            .unwrap();
        let restored = translator
            .translate(&result, language, "javascript", Mode::default())
            .unwrap();
        assert!(
            restored.contains("seat = `${h % 20}`"),
            "{language}: {restored}"
        );
    }
}
