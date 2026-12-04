fn sum_to(n: i64) -> i64 {
    if n == 0 {
        return 0;
    } else {
        let k: i64 = n - 1;
        return sum_to(k) + n;
    }
}
