// Compare texts in Unicode scalar order

// Universal Translator Unicode scalar operation: ut_scalar_compare
fn ut_scalar_compare(left: &str, right: &str) -> i64 {
    match left.cmp(right) {
        std::cmp::Ordering::Less => -1,
        std::cmp::Ordering::Equal => 0,
        std::cmp::Ordering::Greater => 1,
    }
}

fn main() {
    println!("{}", ut_scalar_compare("😀", ""));
    println!("{}", ut_scalar_compare("cat", "catalog"));
    println!("{}", ut_scalar_compare("café", "café"));
    println!("{}", ut_scalar_compare("é", "é"));
}
