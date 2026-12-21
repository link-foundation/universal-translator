# Sieve of Eratosthenes in R: the primes up to 100

limit <- 100L
is_prime <- rep(1L, limit + 1L)
is_prime[1L] <- 0L
is_prime[2L] <- 0L
for (number in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(2L, limit + 1L)) {
    if (is_prime[number + 1L] == 1L) {
        cat(number, "\n", sep = "")
        multiple <- number * number
        while (multiple <= limit) {
            is_prime[multiple + 1L] <- 0L
            multiple <- multiple + number
        }
    }
}
