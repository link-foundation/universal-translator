sum_of_squares <- function(limit) {
    total <- 0L
    for (i in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(1L, limit + 1L)) {
        total <- total + square(i)
    }
    return(total)
}

square <- function(value) {
    return(value * value)
}
