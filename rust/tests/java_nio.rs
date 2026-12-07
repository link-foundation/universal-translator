use universal_translator::Translator;
use universal_translator::meta::walk;

const SOURCE: &str = include_str!("../../examples/rosetta/file-input-output/Main.java");

fn file_operations(source: &str, from: &str) -> Vec<String> {
    let program = Translator::new().to_meta(source, from).unwrap();
    let mut operations = Vec::new();
    walk(&program, |item| {
        if matches!(item.kind.as_str(), "ReadFileBytes" | "WriteFileBytes") {
            operations.push(item.kind.clone());
        }
    });
    operations
}

#[test]
fn reads_the_pinned_java_nio_source_as_raw_bytes() {
    assert_eq!(
        file_operations(SOURCE, "java"),
        ["ReadFileBytes", "WriteFileBytes"]
    );
    let aliases = SOURCE
        .replace(
            "import java.nio.file.Paths;",
            "import java.nio.file.Paths;\nimport java.nio.file.Path;",
        )
        .replace(
            "Files.write(Paths.get(\"output.txt\"), contents);",
            "byte[] copy = contents;\nPath destination = Paths.get(\"output.txt\");
             Path alias = destination;\nFiles.write(alias, copy);",
        );
    assert_eq!(
        file_operations(&aliases, "java"),
        ["ReadFileBytes", "WriteFileBytes"]
    );
}

#[test]
fn leaves_unproven_java_nio_calls_unresolved() {
    assert!(file_operations(SOURCE, "java@1.4").is_empty());
    for (from, to) in [
        ("java.nio.file.Files", "other.Files"),
        ("String[] args", "String[] Files"),
        ("input.txt", "dir//input.txt"),
        ("\"input.txt\"", "\"dir\", \"input.txt\""),
        ("contents);", "contents, null);"),
        (
            "Files.write",
            "System.out.println(contents[0]); Files.write",
        ),
    ] {
        assert!(file_operations(&SOURCE.replace(from, to), "java").is_empty());
    }
}
