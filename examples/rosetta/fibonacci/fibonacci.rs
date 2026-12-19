fn fibonacci(index: i64) -> i64 {
    if index < 2 {
        return index;
    }
    let mut before = 0;
    let mut result = 1;
    for _term in 2..=index {
        let next = before + result;
        before = result;
        result = next;
    }
    result
}

fn main() {
    println!("{}", fibonacci(0));
    println!("{}", fibonacci(1));
    println!("{}", fibonacci(2));
    println!("{}", fibonacci(7));
    println!("{}", fibonacci(12));
    println!("{}", fibonacci(20));
    println!("{}", fibonacci(40));
}
