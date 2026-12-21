//! Check cross-language nesting without building the full grammar runtime.
//! Pass the indented grammar documents as arguments. Uses links-notation 0.31.8.
use links_notation::{LiNo, ParserConfig, format_nested, parse_lino_to_links_with_config};

fn main() {
    for path in std::env::args().skip(1) {
        let text = std::fs::read_to_string(&path).unwrap();
        let config = ParserConfig::without_comments();
        let document = parse_lino_to_links_with_config(&text, &config).unwrap();
        let [
            LiNo::Link {
                id: Some(name),
                values,
            },
        ] = document.as_slice()
        else {
            panic!("Expected one document in {path}");
        };
        assert_eq!(name, "grammar-document");
        let flat = values
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join("\n");
        assert_eq!(
            parse_lino_to_links_with_config(&flat, &config).unwrap(),
            *values
        );
        let written = format_nested(&document);
        assert!(written == text.trim_end(), "Different layout for {path}");
        println!("{} statements in {path}", values.len());
    }
}
