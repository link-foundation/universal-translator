# Factorial in R, defined recursively

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

factorial <- function(number) {
    if (number <= 1L) {
        return(1L)
    }
    return(number * factorial(number - 1L))
}

for (number in 0L:10L) {
    cat(ut_integer_text(number), "! = ", ut_integer_text(factorial(number)), "\n", sep = "")
}
