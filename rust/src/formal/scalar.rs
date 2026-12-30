//! Scalar dialects reuse the expression grammar, token spans and meta rules.
use super::languages::{
    ImmutableParameters, Interpolation, InterpolationStyle, PrintCalls, Syntax, Types, embeds,
    language_syntax,
};
use crate::meta::GrammarError;
mod capabilities;
mod elixir;
pub(super) mod reader;

pub(super) fn syntax(id: &str) -> Result<Syntax, GrammarError> {
    let mut surface = language_syntax(if matches!(id, "crystal" | "elixir") {
        "ruby"
    } else {
        "rust"
    })?;
    if id != "rattle" {
        surface.for_each = None;
        surface.immutable_parameters = ImmutableParameters::No;
    }
    let text_call = |call: &'static [&'static str]| {
        Some(PrintCalls {
            line: &[],
            text: call,
            adjacent: false,
        })
    };
    match id {
        "agda" => Ok(Syntax {
            id: "agda",
            label: "Agda",
            line_comment: "--",
            block_comment: Some(("{-", "-}")),
            symbols: &["→", "ℕ", "⊤", "∞", "<ᵇ", "≡ᵇ", "≤ᵇ", "∧", "∨", "′", "λ"],
            function_keyword: Some("fn"),
            declarations: &["let"],
            types: Some(Types {
                integer: "ℕ",
                text: "String",
                boolean: "Bool",
                nothing: "⊤",
            }),
            print_line: "putStrLn",
            print_calls: Some(PrintCalls {
                line: &["putStrLn"],
                text: &["putStr"],
                adjacent: false,
            }),
            ..surface
        }),
        "blood" | "kova" => {
            const EMBEDS: &[Interpolation] = &[embeds('"', InterpolationStyle::QuotedDollarBraces)];
            surface.block_comment = None;
            surface.nested_comments = false;
            surface.interpolation = EMBEDS;
            surface.for_each = Some("for {variable} in {array}");
            surface.immutable_parameters = ImmutableParameters::Renamed;
            surface.escape_sigils = &["${"];
            if let Some(types) = surface.types.as_mut() {
                types.text = if id == "blood" { "str" } else { "String" };
            }
            if id == "blood" {
                Ok(Syntax {
                    id: "blood",
                    label: "Blood",
                    print_line: "",
                    print_calls: text_call(&["std.sys.Stdio.write_out"]),
                    ..surface
                })
            } else {
                Ok(Syntax {
                    id: "kova",
                    label: "Kova",
                    declarations: &["let", "var"],
                    print_line: "",
                    print_calls: text_call(&["stdout::print"]),
                    ..surface
                })
            }
        }
        "crystal" => Ok(Syntax {
            id: "crystal",
            label: "Crystal",
            operators: super::languages::Operators {
                integer_divide: Some("//"),
                ..surface.operators
            },
            for_each: Some("({array}).each do |{variable}|"),
            family: Some("ruby"),
            return_arrow: Some(":"),
            ..surface
        }),
        "elixir" => Ok(Syntax {
            id: "elixir",
            label: "Elixir",
            for_each: Some("for {variable} <- {array} do"),
            symbols: &["<-"],
            for_in: Some("<-"),
            entry_point: super::languages::EntryPoint::MainFunction,
            body_after: Some("do"),
            print_line: "IO.puts",
            print_calls: Some(PrintCalls {
                line: &["IO.puts"],
                text: &["IO.write"],
                adjacent: false,
            }),
            ..surface
        }),
        "rattle" => Ok(Syntax {
            id: "rattle",
            label: "Rattle",
            family: Some("rust"),
            ..surface
        }),
        _ => Err(GrammarError::new(format!("Unknown scalar language {id}"))),
    }
}
