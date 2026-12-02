// The spellings of an owned text, read as the texts they hold.
fn join(first: &str, second: &str) -> String {
    let mut joined = String::new();
    joined.push_str(first);
    joined.push_str(&format!("-{}", second));
    return joined;
}

fn main() {
    let name = String::from("Fox");
    let copy = name.clone();
    let mut line = format!("{name}{copy}");
    line.push_str(&name);
    println!("{}", join(&line, &copy));
}
