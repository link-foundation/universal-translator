fn main() {
    let mut opened = [0; 101];
    for pass in 1..101 {
        let mut door = pass;
        while door <= 100 {
            opened[door] = 1 - opened[door];
            door += pass;
        }
    }
    for door in 1..101 {
        if opened[door] == 1 {
            println!("{}", door);
        }
    }
}
