fn squared_length(points: Vec<f64>) -> f64 {
    let mut result = 0.0;
    let mut remaining = points.len() as i64;
    while remaining > 0 {
        remaining -= 1;
        let point = points[remaining as usize];
        result += point * point;
    }
    return result;
}

fn main() {
    println!("{}", squared_length(vec![]));
    println!("{}", squared_length(vec![-2.5]));
    println!("{}", squared_length(vec![-3.0, 4.0, -12.0]));
    println!("{}", squared_length(vec![1.5, -2.25, 4.0]));
    println!(
        "{}",
        squared_length(vec![-0.5, 0.0, 3.0, 2.75, -1.0, 0.125])
    );
}
