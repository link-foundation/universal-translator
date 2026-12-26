//! Interactive translation, isolated execution and simplification using the
//! same runtime as the web app. These operations require Node.js and the
//! installed JavaScript package with its dependencies. Set
//! `UNIVERSAL_TRANSLATOR_JS_ROOT` to the package directory for a separate
//! installation. Native translation does not use this companion.
//!
//! JSON travels over stdin. Submitted code runs in the companion's sandbox.
//! Only the local CLI forwards file arguments.

use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, ExitCode, Stdio};

const BRIDGE: &str = "js/src/live/bridge.js";
const CLI: &str = "bin/universal-translator.js";
const PACKAGE: &str = "node_modules/@link-foundation/universal-translator";

fn companion(script: &str) -> Result<Command, String> {
    let mut roots = Vec::new();
    if let Some(root) = std::env::var_os("UNIVERSAL_TRANSLATOR_JS_ROOT") {
        roots.push(PathBuf::from(root));
    } else {
        roots.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")));
        if let Ok(exe) = std::env::current_exe()
            && let Some(bin) = exe.parent()
        {
            roots.push(bin.join(PACKAGE));
            if let Some(prefix) = bin.parent() {
                roots.push(prefix.join(PACKAGE));
                roots.push(prefix.join("lib").join(PACKAGE));
            }
        }
    }
    let path = roots
        .into_iter()
        .map(|root| root.join(script))
        .find(|path| path.is_file())
        .ok_or_else(|| {
            format!(
                "Missing JavaScript companion {script}. Install @link-foundation/universal-translator \
                 and set UNIVERSAL_TRANSLATOR_JS_ROOT to its directory."
            )
        })?;
    let mut command = Command::new("node");
    command.arg(path.canonicalize().map_err(|error| error.to_string())?);
    Ok(command)
}

fn launch_error(error: std::io::Error) -> String {
    format!("Cannot start the JavaScript companion. Check that Node.js is installed: {error}")
}

/// Forward a local live command to Node.js with inherited standard streams.
pub fn run_cli(arguments: &[String]) -> Result<ExitCode, String> {
    if !matches!(
        arguments.first().map(String::as_str),
        Some("discover" | "sync" | "live" | "execute" | "simplify" | "rules" | "standards")
    ) {
        return Err("Expected discover, sync, live, execute, simplify, rules or standards".into());
    }
    let status = companion(CLI)?
        .args(arguments)
        .status()
        .map_err(launch_error)?;
    Ok(ExitCode::from(
        status
            .code()
            .and_then(|code| u8::try_from(code).ok())
            .unwrap_or(1),
    ))
}

pub(crate) fn request(
    operation: &'static str,
    body: &str,
    allow_regex_rules: bool,
) -> Result<String, String> {
    let mut command = companion(BRIDGE)?;
    command.arg(operation);
    if allow_regex_rules {
        command.arg("--allow-regex-rules");
    }
    let mut child = command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(launch_error)?;
    // Close stdin before waiting for a response, and reap the child even
    // when it exits before reading the entire request.
    let sent = child
        .stdin
        .take()
        .expect("piped stdin")
        .write_all(body.as_bytes());
    let output = child
        .wait_with_output()
        .map_err(|error| error.to_string())?;
    if !output.status.success() {
        let message = String::from_utf8_lossy(&output.stderr);
        return Err(if message.trim().is_empty() {
            format!("The JavaScript companion failed with {}", output.status)
        } else {
            message.trim_end().to_owned()
        });
    }
    sent.map_err(|error| error.to_string())?;
    let mut response = String::from_utf8(output.stdout).map_err(|error| error.to_string())?;
    if response.ends_with('\n') {
        response.pop();
    }
    Ok(response)
}

/// Discover a lookup from trusted local JSON with model examples. A caller
/// can explicitly supply publicSearch terms. Never forward HTTP requests here.
pub fn discover_json(body: &str) -> Result<String, String> {
    request("discover", body, false)
}

/// Translate an editor pair, map selections and optionally execute using Node.js.
/// Only enable regular expression rules for trusted requests.
pub fn live_json(body: &str, allow_regex_rules: bool) -> Result<String, String> {
    request("live", body, allow_regex_rules)
}

/// Execute a JSON request in the Node.js companion's WebAssembly or QuickJS sandbox.
pub fn execute_json(body: &str, allow_regex_rules: bool) -> Result<String, String> {
    request("execute", body, allow_regex_rules)
}

/// Simplify SQL or GraphQL through the Node.js companion.
pub fn simplify_json(body: &str) -> Result<String, String> {
    request("simplify", body, false)
}

/// Check and export rules using the editor's notation.
pub fn rules_json(body: &str, allow_regex_rules: bool) -> Result<String, String> {
    request("rules", body, allow_regex_rules)
}

/// Edit language vocabularies and word standards in an isolated request.
pub fn standards_json(body: &str) -> Result<String, String> {
    request("standards", body, false)
}
