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

// The registry includes nested references in multiple source languages.
pub fn source(task: &str) -> (String, String) {
    let registry: serde_json::Value =
        serde_json::from_str(include_str!("../../../data/conformance/reference.json")).unwrap();
    let (path, entry) = registry["programs"]
        .as_object()
        .unwrap()
        .iter()
        .find(|(path, _)| Path::new(path).file_stem().and_then(|s| s.to_str()) == Some(task))
        .unwrap_or_else(|| panic!("missing reference for {task}"));
    let language = entry["language"].as_str().expect("reference language");
    (read(programs().join(path)), language.to_owned())
}

pub fn golden(task: &str, target: &str) -> String {
    read(
        programs()
            .join("translated")
            .join(task)
            .join(format!("{task}.{}", extension(target))),
    )
}
