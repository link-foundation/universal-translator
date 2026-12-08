fn main() {
    for term in 1..11 {
        if term % 5 == 0 {
            println!("{}", term);
            continue;
        }
        print!("{}, ", term);
    }
}
