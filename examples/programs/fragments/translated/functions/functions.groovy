long sumOfSquares(long limit) {
    long total = 0
    for (i in ({ it[0]..<it.max() })([1, limit + 1])) {
        total += square(i)
    }
    return total
}

long square(long value) {
    return value * value
}
