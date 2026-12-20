//! Cargo only discovers tests in a top-level tests directory. Our suites
//! live under rust/tests, so check the targets that Cargo actually sees.
use std::collections::BTreeSet;
use std::path::Path;
use std::process::Command;

#[test]
fn cargo_runs_every_integration_suite() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let output = Command::new(env!("CARGO"))
        .current_dir(root)
        .args(["metadata", "--offline", "--no-deps", "--format-version=1"])
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let metadata: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
    let package = metadata["packages"]
        .as_array()
        .unwrap()
        .iter()
        .find(|pkg| pkg["name"] == env!("CARGO_PKG_NAME"))
        .unwrap();
    let registered: BTreeSet<_> = package["targets"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|target| target["kind"][0] == "test")
        .map(|target| {
            Path::new(target["src_path"].as_str().unwrap())
                .canonicalize()
                .unwrap()
        })
        .collect();
    for entry in root.join("rust/tests").read_dir().unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_some_and(|ext| ext == "rs") {
            assert!(
                registered.contains(&path.canonicalize().unwrap()),
                "Register {} as a [[test]] in Cargo.toml",
                path.display()
            );
        }
    }
}
