fn double(value: i64) -> i64 {
    return value * 2;
}

fn apply_twice(callback: std::rc::Rc<dyn Fn(i64) -> i64>, value: i64) -> i64 {
    return callback.clone()(callback.clone()(value));
}

fn main() {
    let operation: std::rc::Rc<dyn Fn(i64) -> i64> = std::rc::Rc::new(double);
    println!("{}", apply_twice(operation.clone(), 7));
    println!("{}", apply_twice(std::rc::Rc::new(move |value: i64| -> i64 {
        return value + 3;
    }), 7));
}
