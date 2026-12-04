fn sum_to(n: u64) -> u64 {
    if n == 0 {
        return 0;
    } else {
        let k = n - 1;
        return sum_to(k) + n;
    }
}
