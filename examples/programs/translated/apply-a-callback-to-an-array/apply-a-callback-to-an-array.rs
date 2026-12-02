fn apply_to_each(callback: std::rc::Rc<dyn Fn(i64) -> i64>) {
    let values: Vec<i64> = vec![1, 2, 3];
    for &value in &values {
        println!("{}", callback.clone()(value));
    }
}

fn main() {
    apply_to_each(std::rc::Rc::new(move |value: i64| -> i64 {
        return value * 3;
    }));
}
