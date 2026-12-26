//! Tree-sitter import, production coverage and concrete syntax. These
//! operations use the local Node.js companion and the same WebAssembly
//! runtime as the JS grammar entry point.

use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::path::Path;

/// A pair of grammar and node-type documents in either Links Notation or JSON.
/// Keeping the JSON text preserves production order for generator input.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Documents {
    pub grammar: String,
    pub node_types: String,
}

fn request<T: DeserializeOwned>(body: &Value) -> Result<T, String> {
    let output = crate::live::request("tree-sitter", &body.to_string(), false)?;
    serde_json::from_str(&output).map_err(|error| error.to_string())
}

/// Import grammar.json and node-types.json as a pair of Links Notation documents.
pub fn import_tree_sitter_data(grammar: &str, node_types: &str) -> Result<Documents, String> {
    request(&json!({"operation":"import", "grammar":grammar, "nodeTypes":node_types}))
}

impl Documents {
    /// Export the imported Links Notation documents to generator JSON.
    pub fn read_tree_sitter_data(&self) -> Result<Documents, String> {
        request(&json!({"operation":"export", "grammar":self.grammar, "nodeTypes":self.node_types}))
    }

    /// Validate a production mapping and report concept, surface and unmapped
    /// productions, including the resolved mapping and the formatted links.
    pub fn tree_sitter_coverage(&self, mapping: &str) -> Result<Value, String> {
        request(
            &json!({"operation":"coverage", "grammar":self.grammar, "nodeTypes":self.node_types, "mapping":mapping}),
        )
    }

    /// Read one text with a trusted local parser (.wasm or .wasm.gz). The
    /// resulting syntax records UTF-8 byte ranges, including recovered input.
    pub fn read_syntax(
        &self,
        parser: &Path,
        mapping: Option<&str>,
        source: &str,
    ) -> Result<Value, String> {
        let path = parser.to_str().ok_or("Expected a UTF-8 parser path")?;
        request(
            &json!({"operation":"read", "grammar":self.grammar, "nodeTypes":self.node_types,
            "mapping":mapping, "parserPath":path, "source":source}),
        )
    }
}

/// Reconstruct concrete syntax returned by [`Documents::read_syntax`].
pub fn write_syntax(syntax: &Value) -> Result<String, String> {
    request(&json!({"operation":"write", "syntax":syntax}))
}
