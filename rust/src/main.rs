use std::fs;
use std::io::{self, Read, Write};
use std::net::TcpListener;
use universal_translator::custom_rules::lino_value;
use universal_translator::meta::notation::{format_form, format_meta, format_nested_meta};
use universal_translator::meta::{format_number, to_json};
use universal_translator::natural::check_text;
use universal_translator::server::{languages_json, serve, serve_configuration};
use universal_translator::translator::{Translator, languages, natural_languages};
use universal_translator::{
    CustomRules, Detection, Equivalence, Mode, Options, PartialReading, SourceDocument,
    check_binary_equivalence, check_equivalence, nest_grammars, translate_program,
};

const USAGE: &str = "Usage:
  universal-translator translate <from> <to> [file|-] [--cpp-macros preserve|auto|constexpr|values|visitor|inline] [--mode <mode>] [--trace] [--common-library] [--fragment] [--all-or-nothing] [--check-equivalence] [--rules <file.lino>] [--comment-language <natural>] [--comment-from <natural>] [--identifier-language <natural>] [--identifier-from <natural>] [--question-api <api>] [--layout source|target] [--braces same-line|next-line] [--indent <n|tab>] [--function-naming <style>] [--variable-naming <style>] [--candidates]
  universal-translator discover [file|-]
  universal-translator sync [--root <repository>] [--manifest <file>] [--json]
  universal-translator live [file|-]
  universal-translator rules [file|-]
  universal-translator standards [file|-]
  universal-translator execute <from> [file|-] [--backend meta|wasm|javascript] [--timeout-ms n]
  universal-translator simplify sql|graphql [file|-]
  universal-translator meta <language> [file|-] [--json] [--shallow] [--nested] [--generalized|--specialized]
  universal-translator translate-batch [file|-]  Translate a JSON array of {source, from, to} as complete programs
  universal-translator translate-checked-batch [file|-]  Check a JSON array of {source, from, to} in literal mode
  universal-translator check-equivalence <from> <to> [file|-] [translation] [--json]
  universal-translator coverage <language> [file|-] [--json]
  universal-translator detect [file|-] [--json]
  universal-translator translate-program <from|cst> <to> [file|-]
  universal-translator encode-source <language> [file|-]
  universal-translator decode-source [file|-]
  universal-translator encode-cst <language> [file|-]
  universal-translator decode-cst [file|-]
  universal-translator languages [--json]
  universal-translator check-words <natural> [file|-]
  universal-translator serve [--port <port>] [--host <host>]
  universal-translator --version

A language may be a controlled natural language (english, russian,
english-asd-ste100, minimal-english, ...): translate reads and writes
its sentences like any programming language. check-words checks a text
against the rules of a controlled language.

Modes: context-dependent (default), literal, same-effect
--trace writes every pipeline stage to standard error as \"[stage] <json>\".
--common-library prints through common-library/ calls.
--fragment translates statements or definitions on their own.
Parts that cannot be translated become comments and are listed on
standard error; --all-or-nothing fails instead.
The source language may be \"auto\" to detect it.
translate-program accepts JavaScript, Rust, Lean and Rocq.
Use \"wasm\" for the supported WebAssembly version 1 binary subset.
Use \"jvm-class\" for the supported JVM class file subset.
--rules <file.lino> adds source, templates, names and output rules
(indented Links Notation; JSON files are read too).
--comment-language <natural> translates the comments too (only them when
<from> is <to>); --comment-from <natural> names the language of the
comments (detected otherwise).
--identifier-language <natural> translates the declared names too (only
them, in place, when <from> is <to>); --identifier-from <natural> names
the language of the names (detected otherwise).
--layout source (the default) keeps the spaces and blank lines of the
source between programming languages; --layout target writes the layout
of the target.
--braces same-line|next-line puts the brace that opens a block on the line
of its statement or on a line of its own; --indent <n|tab> indents each
block by n spaces or by a tab.
--function-naming and --variable-naming accept camel, pascal, snake, ada or screaming-snake.
--candidates prints the candidate translations, the most probable first:
(text ...) (probability p) (frequency f) (roundTrip r) (coverage c)
<to> may name a version: python@2.
meta prints the meta program as indented Links Notation; --json prints JSON.
It reads comments and strings with the grammars they are written in
(prose, quoted code). --shallow leaves them as plain text.
--generalized and --specialized show the shared or source tree with concrete layout.
--nested also indents the attributes in Links Notation.
check-equivalence checks that a translation does what its source does:
both read into the same meta program when comments, imports, blank
lines, types and mutability are left out. The translation is written by
the translator unless a file is given; the exit code is 1 when they
differ.
coverage prints which parts of a text can be read as indented Links
Notation; detect prints the most likely languages of a text, one per
line. --json prints either as JSON.
discover checks a trusted JSON question against model examples.
sync reports drift against a parity inventory. live reads a JSON editor request.
discover, sync, live, execute, simplify, rules and standards require Node.js
and the JavaScript package (UNIVERSAL_TRANSLATOR_JS_ROOT).
serve answers GET /languages and POST /translate, /live, /execute,
/simplify, /rules and /standards as JSON. PORT, HOST or a .lenv file set the defaults
(8080, 0.0.0.0). --port 0 picks a free port.
Omit the file or pass - to read standard input.";

/// The file of `meta`, `coverage` or `detect` (`[file|-] [--json]`):
/// `Some(None)` reads standard input, `None` means the arguments are wrong.
fn report_file<'a>(trailing: &[&'a str]) -> Option<Option<&'a str>> {
    let files: Vec<&str> = trailing
        .iter()
        .copied()
        .filter(|argument| *argument != "--json")
        .collect();
    let flags = trailing.len() - files.len();
    (files.len() <= 1 && flags <= 1).then(|| files.first().copied())
}

/// The arguments but a flag.
fn without<'a>(trailing: &[&'a str], flag: &str) -> Vec<&'a str> {
    trailing.iter().copied().filter(|it| *it != flag).collect()
}

fn meta_file<'a>(trailing: &[&'a str]) -> Option<Option<&'a str>> {
    let flags = without(&without(trailing, "--shallow"), "--nested");
    report_file(&without(&without(&flags, "--generalized"), "--specialized"))
}

fn source(file: Option<&str>) -> Result<String, String> {
    if let Some(file) = file.filter(|file| *file != "-") {
        fs::read_to_string(file).map_err(|error| format!("{file}: {error}"))
    } else {
        let mut input = String::new();
        io::stdin()
            .read_to_string(&mut input)
            .map_err(|error| error.to_string())?;
        Ok(input)
    }
}

fn source_bytes(file: Option<&str>) -> Result<Vec<u8>, String> {
    if let Some(file) = file.filter(|file| *file != "-") {
        fs::read(file).map_err(|error| format!("{file}: {error}"))
    } else {
        let mut input = Vec::new();
        io::stdin()
            .read_to_end(&mut input)
            .map_err(|error| error.to_string())?;
        Ok(input)
    }
}

/// A JSON value written the way JavaScript's `JSON.stringify(value, null, 2)`
/// writes it.
enum Json {
    Bool(bool),
    Number(f64),
    Text(String),
    List(Vec<Json>),
    Object(Vec<(&'static str, Json)>),
}

impl Json {
    fn write(&self, indent: usize, out: &mut String) {
        let inner = "  ".repeat(indent + 1);
        let close = "  ".repeat(indent);
        match self {
            Json::Bool(flag) => out.push_str(&flag.to_string()),
            Json::Number(value) => out.push_str(&format_number(*value)),
            Json::Text(text) => out.push_str(&serde_json::to_string(text).unwrap_or_default()),
            Json::List(items) if items.is_empty() => out.push_str("[]"),
            Json::Object(entries) if entries.is_empty() => out.push_str("{}"),
            Json::List(items) => {
                out.push_str("[\n");
                for (index, item) in items.iter().enumerate() {
                    out.push_str(&inner);
                    item.write(indent + 1, out);
                    out.push_str(if index + 1 < items.len() { ",\n" } else { "\n" });
                }
                out.push_str(&close);
                out.push(']');
            }
            Json::Object(entries) => {
                out.push_str("{\n");
                for (index, (key, value)) in entries.iter().enumerate() {
                    out.push_str(&format!("{inner}\"{key}\": "));
                    value.write(indent + 1, out);
                    out.push_str(if index + 1 < entries.len() {
                        ",\n"
                    } else {
                        "\n"
                    });
                }
                out.push_str(&close);
                out.push('}');
            }
        }
    }

    fn pretty(&self) -> String {
        let mut out = String::new();
        self.write(0, &mut out);
        out + "\n"
    }

    /// A plain value as Links Notation (a list or a record is not one).
    fn lino_value(&self) -> String {
        match self {
            Json::Bool(flag) => flag.to_string(),
            Json::Number(value) => format_number(*value),
            Json::Text(text) => lino_value(text),
            Json::List(_) | Json::Object(_) => String::new(),
        }
    }

    /// A record as one line of links: (field value) (field value) ...
    fn lino_links(&self) -> String {
        match self {
            Json::Object(entries) => entries
                .iter()
                .map(|(field, value)| format!("({field} {})", value.lino_value()))
                .collect::<Vec<_>>()
                .join(" "),
            other => other.lino_value(),
        }
    }

    /// A report as indented Links Notation, as the JavaScript CLI writes it:
    /// every field is unique, so it is "name: value"; a list gets one record
    /// per line under its name, and an empty list writes nothing. A list on
    /// its own is one record per line.
    fn lino(&self) -> String {
        let lines: Vec<String> = match self {
            Json::Object(entries) => entries
                .iter()
                .flat_map(|(field, value)| match value {
                    Json::List(items) if items.is_empty() => Vec::new(),
                    Json::List(items) => std::iter::once(format!("{field}:"))
                        .chain(items.iter().map(|item| format!("  {}", item.lino_links())))
                        .collect(),
                    value => vec![format!("{field}: {}", value.lino_value())],
                })
                .collect(),
            Json::List(items) => items.iter().map(Json::lino_links).collect(),
            other => vec![other.lino_value()],
        };
        lines.iter().map(|line| format!("{line}\n")).collect()
    }

    /// The report as JSON with `--json`, as Links Notation otherwise.
    fn report(&self, json: bool) -> String {
        if json { self.pretty() } else { self.lino() }
    }
}

fn count(value: usize) -> Json {
    Json::Number(value as f64)
}

/// What `coverage` prints: the summary and where each part starts and ends.
fn coverage_report(reading: &PartialReading, json: bool) -> String {
    let errors = reading
        .errors
        .iter()
        .map(|error| {
            Json::Object(vec![
                ("line", count(error.line)),
                ("endLine", count(error.end_line)),
                ("message", Json::Text(error.message.clone())),
                ("source", Json::Text(error.source.clone())),
            ])
        })
        .collect();
    let parts = reading
        .parts
        .iter()
        .map(|part| {
            let mut entries = vec![
                ("start", count(part.start)),
                ("end", count(part.end)),
                ("status", Json::Text(part.status.as_str().to_owned())),
            ];
            if let Some(kind) = part.kind {
                entries.push(("kind", Json::Text(kind.as_str().to_owned())));
            }
            if let Some(message) = &part.message {
                entries.push(("message", Json::Text(message.clone())));
            }
            entries.push(("line", count(part.line)));
            entries.push(("endLine", count(part.end_line)));
            Json::Object(entries)
        })
        .collect();
    Json::Object(vec![
        ("complete", Json::Bool(reading.complete)),
        ("lines", count(reading.lines)),
        ("readLines", count(reading.read_lines)),
        ("coverage", Json::Number(reading.coverage)),
        ("errors", Json::List(errors)),
        ("parts", Json::List(parts)),
    ])
    .report(json)
}

/// What `check-equivalence` prints.
fn equivalence_report(result: &Equivalence, json: bool) -> String {
    let differences = result
        .differences
        .iter()
        .map(|difference| {
            Json::Object(vec![
                ("line", count(difference.line)),
                ("source", Json::Text(difference.source.clone())),
                ("target", Json::Text(difference.target.clone())),
            ])
        })
        .collect();
    Json::Object(vec![
        ("equivalent", Json::Bool(result.equivalent)),
        ("metaLines", count(result.meta_lines)),
        ("differences", Json::List(differences)),
    ])
    .report(json)
}

/// `check-equivalence <from> <to> [file|-] [translation] [--json]`: the
/// report, and an error after it when the two differ.
fn check_equivalence_command(arguments: &[&str]) -> (String, Option<String>) {
    let json = arguments.contains(&"--json");
    let arguments = without(arguments, "--json");
    let [from, to, files @ ..] = arguments.as_slice() else {
        return (String::new(), Some(USAGE.into()));
    };
    if files.len() > 2 {
        return (String::new(), Some(USAGE.into()));
    }
    let checked = (|| {
        let file = files.first().copied();
        let translator = Translator::new();
        let options = Options::default();
        if matches!(*from, "wasm" | "jvm-class") {
            let bytes = source_bytes(file)?;
            let translation = files.get(1).map(|file| source(Some(file))).transpose()?;
            return check_binary_equivalence(
                &translator,
                (&bytes, from),
                (translation.as_deref(), to),
                options,
            )
            .map_err(|error| error.to_string());
        }
        let text = source(file)?;
        let translation = files.get(1).map(|file| source(Some(file))).transpose()?;
        check_equivalence(
            &translator,
            (&text, from),
            (translation.as_deref(), to),
            options,
        )
        .map_err(|error| error.to_string())
    })();
    match checked {
        Ok(result) => {
            let failure = (!result.equivalent)
                .then(|| format!("The {to} translation does not do what the {from} source does"));
            (equivalence_report(&result, json), failure)
        }
        Err(error) => (String::new(), Some(error)),
    }
}

/// What `detect` prints: the likeliest languages first.
fn detection_report(detections: &[Detection], json: bool) -> String {
    Json::List(
        detections
            .iter()
            .map(|detection| {
                Json::Object(vec![
                    ("id", Json::Text(detection.id.clone())),
                    ("natural", Json::Bool(detection.natural)),
                    ("reads", Json::Bool(detection.reads)),
                    ("coverage", Json::Number(detection.coverage)),
                    ("score", Json::Number(detection.score)),
                ])
            })
            .collect(),
    )
    .report(json)
}

/// What `translate --candidates` prints: one candidate per line, the most
/// probable first.
fn candidates_report(
    translator: &Translator,
    (source, from, to): (&str, &str, &str),
    options: Options,
    whole: bool,
) -> Result<String, String> {
    if whole {
        return Err("--candidates takes no --all-or-nothing or --fragment".to_owned());
    }
    Ok(translator
        .translate_candidates(source, from, to, options)
        .map_err(|error| error.to_string())?
        .into_iter()
        .map(|candidate| {
            Json::Object(vec![
                ("text", Json::Text(candidate.text)),
                ("probability", Json::Number(candidate.probability)),
                ("frequency", Json::Number(candidate.frequency)),
                ("roundTrip", Json::Number(candidate.round_trip)),
                ("coverage", Json::Number(candidate.coverage)),
            ])
            .lino_links()
                + "\n"
        })
        .collect())
}

fn checked_output(result: Equivalence) -> Result<String, String> {
    if result.equivalent {
        Ok(result.translation)
    } else {
        Err(format!(
            "Ontology read-back differs: {}",
            equivalence_report(&result, true)
        ))
    }
}

fn translate_batch(input: &str, checked: bool) -> Result<String, String> {
    let tasks: Vec<serde_json::Value> =
        serde_json::from_str(input).map_err(|error| error.to_string())?;
    let translator = Translator::new();
    let results = tasks
        .into_iter()
        .map(|task| {
            let (Some(source), Some(from), Some(to)) = (
                task["source"].as_str(),
                task["from"].as_str(),
                task["to"].as_str(),
            ) else {
                return Err("Expected an array of {source, from, to} strings");
            };
            let result = if checked {
                let options = Options {
                    mode: Mode::Literal,
                    ..Options::default()
                };
                check_equivalence(&translator, (source, from), (None, to), options)
                    .map_err(|error| error.to_string())
                    .and_then(checked_output)
            } else {
                translator
                    .translate(source, from, to, Mode::default())
                    .map_err(|error| error.to_string())
            };
            Ok(match result {
                Ok(translation) => serde_json::json!({ "translation": translation }),
                Err(error) => serde_json::json!({ "error": error }),
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    serde_json::to_string(&results)
        .map(|text| text + "\n")
        .map_err(|error| error.to_string())
}

fn translate(from: &str, to: &str, arguments: &[&str]) -> Result<String, String> {
    let mut file = None;
    let mut mode = None;
    let mut cpp_macros = None;
    let mut trace = false;
    let mut common_library = false;
    let mut fragment = false;
    let mut all_or_nothing = false;
    let mut verify = false;
    let mut candidates = false;
    let mut rules = None;
    let mut comment_language = None;
    let mut comment_from = None;
    let mut identifier_language = None;
    let mut identifier_from = None;
    let mut question_api = None;
    let mut layout = None;
    let mut style = universal_translator::Style::default();
    let mut function_naming = None;
    let mut variable_naming = None;
    let mut arguments = arguments.iter().copied();
    // An option with a value takes one value, given once.
    fn value<'a>(
        argument: &str,
        set: bool,
        arguments: &mut impl Iterator<Item = &'a str>,
    ) -> Result<&'a str, String> {
        arguments
            .next()
            .filter(|value| !set && !value.is_empty() && !value.starts_with('-'))
            .ok_or_else(|| format!("Expected a single value for {argument}"))
    }
    while let Some(argument) = arguments.next() {
        match argument {
            "--trace" => trace = true,
            "--common-library" => common_library = true,
            "--fragment" => fragment = true,
            "--all-or-nothing" => all_or_nothing = true,
            "--check-equivalence" => verify = true,
            "--candidates" => candidates = true,
            "--rules" => {
                let value = arguments
                    .next()
                    .filter(|_| rules.is_none())
                    .ok_or("Expected a single rules file for --rules")?;
                let text =
                    fs::read_to_string(value).map_err(|error| format!("{value}: {error}"))?;
                rules = Some(CustomRules::from_text(&text)?);
            }
            "--cpp-macros" => {
                cpp_macros = Some(value(argument, cpp_macros.is_some(), &mut arguments)?.parse()?);
            }
            "--mode" => {
                mode = Some(value(argument, mode.is_some(), &mut arguments)?.parse::<Mode>()?);
            }
            "--comment-language" => {
                comment_language =
                    Some(value(argument, comment_language.is_some(), &mut arguments)?);
            }
            "--question-api" => {
                question_api = Some(value(argument, question_api.is_some(), &mut arguments)?);
            }
            "--layout" => {
                layout = Some(
                    value(argument, layout.is_some(), &mut arguments)?
                        .parse::<universal_translator::TextLayout>()?,
                );
            }
            "--function-naming" => {
                function_naming =
                    Some(value(argument, function_naming.is_some(), &mut arguments)?.parse()?);
            }
            "--variable-naming" => {
                variable_naming =
                    Some(value(argument, variable_naming.is_some(), &mut arguments)?.parse()?);
            }
            "--braces" => {
                style.braces =
                    Some(value(argument, style.braces.is_some(), &mut arguments)?.parse()?);
            }
            "--indent" => {
                style.indent =
                    Some(value(argument, style.indent.is_some(), &mut arguments)?.parse()?);
            }
            "--comment-from" => {
                comment_from = Some(value(argument, comment_from.is_some(), &mut arguments)?);
            }
            "--identifier-language" => {
                identifier_language = Some(value(
                    argument,
                    identifier_language.is_some(),
                    &mut arguments,
                )?);
            }
            "--identifier-from" => {
                identifier_from = Some(value(argument, identifier_from.is_some(), &mut arguments)?);
            }
            part if (part == "-" || !part.starts_with('-')) && file.is_none() => file = Some(part),
            _ => return Err(format!("Unexpected argument {argument}")),
        }
    }
    if verify && (fragment || candidates) {
        return Err("--check-equivalence requires one complete program".into());
    }
    let mut translator = Translator::new().with_rules(rules.unwrap_or_default());
    if trace {
        // Every pipeline stage as JSON, so a translation can be followed
        // rule layer by rule layer.
        translator = translator.with_trace(|stage, tree| {
            eprintln!("[{stage}] {}", to_json(Some(&tree.clone().into())));
        });
    }
    let mut options = Options {
        mode: mode.unwrap_or_default(),
        cpp_macros: cpp_macros.unwrap_or_default(),
        common_library,
        layout: layout.unwrap_or_default(),
        style,
        function_naming,
        variable_naming,
        ..Options::default()
    };
    if let Some(api) = question_api {
        options = options
            .with_question_api(api)
            .map_err(|error| error.to_string())?;
    }
    // --comment-from only matters with --comment-language.
    if let Some(comment_language) = comment_language {
        options = options
            .with_comment_language(comment_language, comment_from)
            .map_err(|error| error.to_string())?;
    }
    // --identifier-from only matters with --identifier-language.
    if let Some(identifier_language) = identifier_language {
        options = options
            .with_identifier_language(identifier_language, identifier_from)
            .map_err(|error| error.to_string())?;
    }
    if matches!(from, "wasm" | "jvm-class") {
        if fragment || candidates {
            return Err(if from == "wasm" {
                "WebAssembly binary translation requires a complete module and one reading"
            } else {
                "JVM class translation requires a complete class and one reading"
            }
            .into());
        }
        let source = source_bytes(file)?;
        if verify {
            return check_binary_equivalence(&translator, (&source, from), (None, to), options)
                .map_err(|error| error.to_string())
                .and_then(checked_output);
        }
        return if from == "wasm" {
            translator.translate_wasm(&source, to, options)
        } else {
            translator.translate_jvm_class(&source, to, options)
        }
        .map_err(|error| error.to_string());
    }
    let source = source(file)?;
    let language = if from == "auto"
        && source.trim().is_empty()
        && !verify
        && !candidates
        && !all_or_nothing
    {
        to.to_owned()
    } else if from == "auto" {
        let detected = translator
            .detect_language(&source, 5)
            .into_iter()
            .next()
            .ok_or("The language of the text could not be detected")?
            .id;
        eprintln!("Detected language: {detected}");
        detected
    } else {
        from.to_owned()
    };
    if verify {
        return check_equivalence(&translator, (&source, &language), (None, to), options)
            .map_err(|error| error.to_string())
            .and_then(checked_output);
    }
    if candidates {
        return candidates_report(
            &translator,
            (&source, &language, to),
            options,
            fragment || all_or_nothing,
        );
    }
    // --fragment translates statements, definitions or a
    // whole program into the same kind of fragment. By default every part
    // that can be translated is, and the others are marked and listed on
    // standard error; --all-or-nothing fails at the first part it cannot
    // read.
    if all_or_nothing {
        return if fragment {
            translator.translate_fragment(&source, &language, to, options)
        } else {
            translator.translate_with(&source, &language, to, options)
        }
        .map_err(|error| error.to_string());
    }
    let result = translator
        .translate_partial(&source, &language, to, options, fragment)
        .map_err(|error| error.to_string())?;
    if !result.complete {
        eprintln!(
            "Translated {} of {} lines; {} part(s) could not be translated:",
            result.read_lines,
            result.lines,
            result.errors.len()
        );
        for error in &result.errors {
            let place = if error.end_line > error.line {
                format!("lines {}-{}", error.line, error.end_line)
            } else {
                format!("line {}", error.line)
            };
            eprintln!("  {place}: {}", error.message);
        }
    }
    Ok(result.text)
}

/// Start the server and answer requests until the process is stopped.
fn serve_command(arguments: &[&str]) -> Result<String, String> {
    let arguments: Vec<String> = arguments
        .iter()
        .map(|argument| (*argument).to_owned())
        .collect();
    let environment = std::env::vars().collect();
    let directory = std::env::current_dir().map_err(|error| error.to_string())?;
    let configuration = serve_configuration(&arguments, &environment, &directory)?;
    let listener = TcpListener::bind((configuration.host.as_str(), configuration.port))
        .map_err(|error| format!("{}:{}: {error}", configuration.host, configuration.port))?;
    let address = listener.local_addr().map_err(|error| error.to_string())?;
    println!(
        "Listening on http://{}:{}",
        configuration.host,
        address.port()
    );
    io::stdout().flush().map_err(|error| error.to_string())?;
    serve(&listener, false);
    Ok(String::new())
}

fn run(arguments: &[String]) -> Result<String, String> {
    let arguments: Vec<&str> = arguments.iter().map(String::as_str).collect();
    match arguments.as_slice() {
        [] | ["--help" | "-h"] => Ok(format!("{USAGE}\n")),
        ["--version" | "-v"] => Ok(format!("{}\n", env!("CARGO_PKG_VERSION"))),
        ["languages", "--json"] => Ok(format!("{}\n", languages_json())),
        ["languages"] => Ok(languages()
            .into_iter()
            .map(|language| {
                let kind = if language.machine { " (machine)" } else { "" };
                format!("{}\t{}{kind}\n", language.id, language.label)
            })
            .chain(
                natural_languages()
                    .into_iter()
                    .map(|language| format!("{}\t{} (natural)\n", language.id, language.label)),
            )
            .collect()),
        ["check-words", language, trailing @ ..] if trailing.len() <= 1 => {
            let problems = check_text(&source(trailing.first().copied())?, language)?;
            if problems.is_empty() {
                Ok(format!("The text keeps the rules of {language}\n"))
            } else {
                Err(problems.join("\n"))
            }
        }
        ["meta", language, trailing @ ..] if meta_file(trailing).is_some() => {
            let json = trailing.contains(&"--json");
            let file = meta_file(trailing).flatten();
            let translator = Translator::new();
            let specialized = trailing.contains(&"--specialized");
            let generalized = trailing.contains(&"--generalized");
            if specialized && generalized {
                return Err("Choose one Meta form".into());
            }
            let text = source(file)?;
            let meta = if specialized {
                translator.parse_meta(&text, language)
            } else {
                translator.to_meta(&text, language)
            }
            .map_err(|error| error.to_string())?;
            let meta = if specialized {
                meta.with_layout()
            } else if generalized {
                universal_translator::meta::library::generalize(meta).with_layout()
            } else if trailing.contains(&"--shallow") {
                meta
            } else {
                nest_grammars(&meta, language, &translator)
            };
            Ok(if json {
                // Indented like the JavaScript CLI; the fields are in name order.
                let compact = to_json(Some(&meta.into()));
                serde_json::from_str::<serde_json::Value>(&compact)
                    .and_then(|value| serde_json::to_string_pretty(&value))
                    .unwrap_or(compact)
                    + "\n"
            } else if specialized || generalized {
                format_form(&meta, trailing.contains(&"--nested"))
            } else if trailing.contains(&"--nested") {
                format_nested_meta(&meta)
            } else {
                format_meta(&meta)
            })
        }
        ["coverage", language, trailing @ ..] if report_file(trailing).is_some() => {
            let reading = Translator::new()
                .parse_partial(&source(report_file(trailing).flatten())?, language)
                .map_err(|error| error.to_string())?;
            Ok(coverage_report(&reading, trailing.contains(&"--json")))
        }
        ["detect", trailing @ ..] if report_file(trailing).is_some() => Ok(detection_report(
            &Translator::new().detect_language(&source(report_file(trailing).flatten())?, 5),
            trailing.contains(&"--json"),
        )),
        ["encode-source", language, trailing @ ..] if trailing.len() <= 1 => {
            let document = SourceDocument {
                language: (*language).to_owned(),
                source: source(trailing.first().copied())?,
            };
            Ok(document.to_links_notation()? + "\n")
        }
        ["decode-source", trailing @ ..] if trailing.len() <= 1 => {
            Ok(SourceDocument::from_links_notation(&source(trailing.first().copied())?)?.source)
        }
        ["encode-cst", language, trailing @ ..] if trailing.len() <= 1 => {
            let document = SourceDocument {
                language: (*language).to_owned(),
                source: source(trailing.first().copied())?,
            };
            Ok(document.syntax_network()?.to_lino())
        }
        ["decode-cst", trailing @ ..] if trailing.len() <= 1 => {
            Ok(SourceDocument::from_syntax_notation(&source(trailing.first().copied())?)?.source)
        }
        ["serve", trailing @ ..] => serve_command(trailing),
        [
            command @ ("translate-batch" | "translate-checked-batch"),
            trailing @ ..,
        ] if trailing.len() <= 1 => translate_batch(
            &source(trailing.first().copied())?,
            *command == "translate-checked-batch",
        ),
        ["translate", from, to, trailing @ ..] => translate(from, to, trailing),
        ["translate-program", from, to, trailing @ ..] if trailing.len() <= 1 => {
            let input = source(trailing.first().copied())?;
            let document = if *from == "cst" {
                SourceDocument::from_syntax_notation(&input)?
            } else {
                SourceDocument {
                    language: (*from).to_owned(),
                    source: input,
                }
            };
            translate_program(&document, to)
        }
        _ => Err(USAGE.into()),
    }
}

fn main() -> std::process::ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    if matches!(
        arguments.first().map(String::as_str),
        Some("discover" | "sync" | "live" | "execute" | "simplify" | "rules" | "standards")
    ) {
        return universal_translator::live::run_cli(&arguments).unwrap_or_else(|error| {
            eprintln!("{error}");
            std::process::ExitCode::FAILURE
        });
    }
    if arguments.first().map(String::as_str) == Some("check-equivalence") {
        let arguments: Vec<&str> = arguments[1..].iter().map(String::as_str).collect();
        let (output, failure) = check_equivalence_command(&arguments);
        let written = io::stdout().write_all(output.as_bytes());
        return match (failure, written) {
            (None, Ok(())) => std::process::ExitCode::SUCCESS,
            (Some(error), _) => {
                eprintln!("{error}");
                std::process::ExitCode::FAILURE
            }
            (None, Err(error)) => {
                eprintln!("{error}");
                std::process::ExitCode::FAILURE
            }
        };
    }
    match run(&std::env::args().skip(1).collect::<Vec<_>>()).and_then(|output| {
        io::stdout()
            .write_all(output.as_bytes())
            .map_err(|error| error.to_string())
    }) {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            std::process::ExitCode::FAILURE
        }
    }
}
