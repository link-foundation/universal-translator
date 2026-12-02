fn main() {
    // Real array values retain their fractional part when stored and read.
    let mut measurements: Vec<f64> = vec![1.0, 2.5];
    measurements[0] = measurements[0] + 2.75;
    measurements[1] = measurements[1] - 43.0;
    println!("{}", measurements.len() as i64);
    println!("{}", measurements[0]);
    println!("{}", measurements[1]);
}
