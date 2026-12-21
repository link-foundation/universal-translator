# Sieve of Eratosthenes in R: the primes up to 100

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

limit <- 100L
is_prime <- rep(1L, limit + 1L)
is_prime[1L] <- 0L
is_prime[2L] <- 0L
for (number in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(2L, limit + 1L)) {
    if (is_prime[number + 1L] == 1L) {
        cat(ut_integer_text(number), "\n", sep = "")
        multiple <- number * number
        while (multiple <= limit) {
            is_prime[multiple + 1L] <- 0L
            multiple <- multiple + number
        }
    }
}
