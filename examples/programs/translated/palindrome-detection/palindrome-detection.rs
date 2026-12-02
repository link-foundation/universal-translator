// Check if a text reads the same in both directions

// Universal Translator Unicode scalar operation: ut_scalar_length
fn ut_scalar_length(text: &str) -> i64 {
    text.chars().count() as i64
}

// Universal Translator Unicode scalar operation: ut_scalar_at
fn ut_scalar_at(text: &str, index: i64) -> String {
    <usize as std::convert::TryFrom<i64>>::try_from(index).ok()
        .and_then(|index| text.chars().nth(index))
        .map_or_else(String::new, |value| value.to_string())
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
fn ut_scalar_compare(left: &str, right: &str) -> i64 {
    match left.cmp(right) {
        std::cmp::Ordering::Less => -1,
        std::cmp::Ordering::Equal => 0,
        std::cmp::Ordering::Greater => 1,
    }
}

fn palindrome(input: &str) -> &str {
    let size: i64 = ut_scalar_length(input);
    for index in 0..size {
        let first = ut_scalar_at(input, index);
        let last = ut_scalar_at(input, size - index - 1);
        if ut_scalar_compare(&first, &last) != 0 {
            return "no";
        }
    }
    return "yes";
}

fn main() {
    println!("{}", palindrome("😀a😀"));
    println!("{}", palindrome("😀ab"));
    println!("{}", palindrome(""));
}
