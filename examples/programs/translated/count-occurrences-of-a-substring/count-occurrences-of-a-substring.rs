// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
fn ut_scalar_length(text: &str) -> i64 {
    text.chars().count() as i64
}

// Universal Translator Unicode scalar operation: ut_scalar_slice
fn ut_scalar_slice(text: &str, start: i64, end: i64) -> String {
    let start = <usize as std::convert::TryFrom<i64>>::try_from(start.max(0)).unwrap_or(usize::MAX);
    let end = <usize as std::convert::TryFrom<i64>>::try_from(end.max(0)).unwrap_or(usize::MAX);
    text.chars().skip(start).take(end.saturating_sub(start)).collect()
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
fn ut_scalar_compare(left: &str, right: &str) -> i64 {
    match left.cmp(right) {
        std::cmp::Ordering::Less => -1,
        std::cmp::Ordering::Equal => 0,
        std::cmp::Ordering::Greater => 1,
    }
}

fn occurrences(haystack: &str, needle: &str) -> i64 {
    let width: i64 = ut_scalar_length(needle);
    if width == 0 {
        return 0;
    }
    let mut count: i64 = 0;
    let mut index: i64 = 0;
    let size: i64 = ut_scalar_length(haystack);
    while index + width <= size {
        if ut_scalar_compare(&ut_scalar_slice(haystack, index, index + width), needle) == 0 {
            count += 1;
            index += width;
        } else {
            index += 1;
        }
    }
    return count;
}

fn main() {
    println!("{}", occurrences("😀a😀a😀", "😀a"));
    println!("{}", occurrences("aaaaa", "aa"));
    println!("{}", occurrences("😀", ""));
}
