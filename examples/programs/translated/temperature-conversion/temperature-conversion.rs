// Convert temperatures between Celsius and Fahrenheit
fn to_fahrenheit(celsius: f64) -> f64 {
    return celsius * 9.0 / 5.0 + 32.0;
}

fn to_celsius(fahrenheit: f64) -> f64 {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

fn main() {
    println!("{}", to_fahrenheit(37.5));
    println!("{}", to_fahrenheit(-17.5));
    println!("{}", to_celsius(99.5));
    println!("{}", to_celsius(0.5));
}
