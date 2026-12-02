// Texts built at run time: appended in a loop, joined, copied and returned.
fn repeat(text: &str, count: i64) -> String {
    let mut result = String::new();
    for index in 0..count {
        result.push_str(text);
    }
    return result;
}

fn greet(person: &str) -> String {
    return format!("Hello, {}!", person);
}

// A parameter is borrowed, so the text it grows into is a copy.
fn shout(words: &str) -> String {
    let mut words = String::from(words);
    words.push_str("!");
    return words;
}

// A literal, a variable and a parameter are returned where a built text is.
fn label(fallback: &str, count: i64) -> String {
    let name = String::from("nothing");
    if count > 1 {
        return format!("count {}", count);
    }
    if count > 0 {
        return name;
    }
    return String::from(fallback);
}

// Nothing is built here, so the texts stay borrowed.
fn pick(text: &str, count: i64) -> &str {
    if count > 0 {
        return text;
    }
    return "none";
}

fn frame(text: &str, count: i64) -> String {
    let mut result = String::new();
    let side = repeat("-", count);
    result.push_str(&side);
    result.push_str(&greet(text));
    result = format!("{}{}", result, count);
    result = format!("{}{}", result, result);
    return result;
}

fn main() {
    let first = greet("World");
    let second = greet(&first);
    println!("{}", second);
    println!("{}", greet(&greet("you")));
    println!("{}", greet(&format!("a{}", 1)));
    println!("{}", repeat("ha", 5));
    println!("{}", shout("hey"));
    println!("{}", label("some", 2));
    println!("{}", label("some", 1));
    println!("{}", label("some", 0));
    let word = "kept";
    println!("{}", pick(word, 1));
    println!("{}", pick(word, 0));
    println!("{}", frame("you", 2));
    let mut line = String::from("a");
    line.push_str("b");
    line = format!("{}{}", line, line);
    println!("{}", line);
    line = String::from("c");
    line = format!("{}{}", line, 1);
    println!("{}", line);
    let mut copy = second.clone();
    copy.push_str("?");
    println!("{}", copy);
    println!("{}", second);
    let year: i64 = 2024;
    let shown = format!("{}", year);
    println!("{}", shown);
}
