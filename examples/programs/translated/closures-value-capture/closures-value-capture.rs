fn make_adder(offset: i64) -> std::rc::Rc<dyn Fn(i64) -> i64> {
    let scale: i64 = 2;
    let add: std::rc::Rc<dyn Fn(i64) -> i64> = std::rc::Rc::new(move |value: i64| -> i64 {
        return value + offset * scale;
    });
    return add.clone();
}

fn main() {
    let add_six: std::rc::Rc<dyn Fn(i64) -> i64> = make_adder(3);
    let add_ten: std::rc::Rc<dyn Fn(i64) -> i64> = make_adder(5);
    println!("{}", add_six.clone()(10));
    println!("{}", add_ten.clone()(10));
    println!("{}", add_six.clone()(20));
}
