fn square(value: i64) -> i64 {
    return value * value;
}

fn add_one(value: i64) -> i64 {
    return value + 1;
}

fn compose(outer: std::rc::Rc<dyn Fn(i64) -> i64>, inner: std::rc::Rc<dyn Fn(i64) -> i64>) -> std::rc::Rc<dyn Fn(i64) -> i64> {
    return { let inner = inner.clone(); let outer = outer.clone(); std::rc::Rc::new(move |value: i64| -> i64 {
        return outer.clone()(inner.clone()(value));
    }) };
}

fn main() {
    let square_after_add: std::rc::Rc<dyn Fn(i64) -> i64> = compose(std::rc::Rc::new(square), std::rc::Rc::new(add_one));
    let add_after_square: std::rc::Rc<dyn Fn(i64) -> i64> = compose(std::rc::Rc::new(add_one), std::rc::Rc::new(square));
    println!("{}", square_after_add.clone()(4));
    println!("{}", add_after_square.clone()(4));
    println!("{}", compose(square_after_add.clone(), add_after_square.clone())(2));
}
