use std::fs;
use std::path::{Path, PathBuf};

fn programs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs")
}

fn read(path: PathBuf) -> String {
    fs::read_to_string(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

/// The tasks with committed machine output. The shared grammar tests
/// verify that every unwritten pair has a declared refusal.
pub fn tasks() -> Vec<String> {
    let folder = programs().join("translated");
    let mut names: Vec<String> = fs::read_dir(&folder)
        .expect("the goldens folder")
        .map(|entry| {
            entry
                .expect("a golden entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .filter(|task| folder.join(task).join(format!("{task}.asm")).is_file())
        .collect();
    names.sort();
    names
}

fn extension(target: &str) -> &'static str {
    match target {
        "nasm" => "asm",
        "gas" => "s",
        "arm64" => "arm64",
        "cil" => "il",
        "jvm" => "j",
        "llvm" => "ll",
        "wat" => "wat",
        other => panic!("not a machine target: {other}"),
    }
}

// The shared reference registry includes nested callback and object examples.
pub fn source(task: &str) -> String {
    let registry: serde_json::Value =
        serde_json::from_str(include_str!("../../../data/conformance/reference.json")).unwrap();
    let file = format!("{task}.js");
    let path = registry["programs"]
        .as_object()
        .unwrap()
        .keys()
        .find(|path| Path::new(path).ends_with(&file))
        .unwrap_or_else(|| panic!("missing JavaScript reference for {task}"));
    read(programs().join(path))
}

pub fn golden(task: &str, target: &str) -> String {
    read(
        programs()
            .join("translated")
            .join(task)
            .join(format!("{task}.{}", extension(target))),
    )
}
