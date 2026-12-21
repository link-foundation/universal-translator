# Fibonacci sequence in R, computed iteratively

fibonacci <- function(count) {
    previous <- 0L
    current <- 1L
    for (step in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(0L, count)) {
        next_ <- previous + current
        previous <- current
        current <- next_
    }
    return(previous)
}

for (index in 0L:20L) {
    cat("fibonacci(", index, ") = ", fibonacci(index), "\n", sep = "")
}
