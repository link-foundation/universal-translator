// Inspect the dependency's representation of empty named links without
// building the translator or its larger grammar dependency.
fn main() {
    for source in [
        "templates:\n  english:\n    print-line: \n",
        "templates:\n  english:\n    (print-line:)\n",
        "templates:\n  english:\n    print-line\n",
        "templates:\n  english:\n    print-line: 'Tell {value}'\n",
    ] {
        println!(
            "{source:?}: {:?}",
            links_notation::parse_lino_to_links(source)
        );
    }
}
