# Ackermann function in R, defined recursively

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

ackermann <- function(first, second) {
    if (first == 0L) {
        return(second + 1L)
    }
    if (second == 0L) {
        return(ackermann(first - 1L, 1L))
    }
    return(ackermann(first - 1L, ackermann(first, second - 1L)))
}

for (first in 0L:3L) {
    for (second in 0L:4L) {
        cat("ackermann(", ut_integer_text(first), ", ", ut_integer_text(second), ") = ", ut_integer_text(ackermann(first, second)), "\n", sep = "")
    }
}
