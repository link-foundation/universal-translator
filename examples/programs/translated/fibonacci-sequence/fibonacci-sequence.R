# Fibonacci sequence in R, computed iteratively

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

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
    cat("fibonacci(", ut_integer_text(index), ") = ", ut_integer_text(fibonacci(index)), "\n", sep = "")
}
