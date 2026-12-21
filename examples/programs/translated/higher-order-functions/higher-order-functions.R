# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

double <- function(value) {
    base::force(value)
    return(value * 2L)
}

apply_twice <- function(callback, value) {
    base::force(callback)
    base::force(value)
    return(callback(callback(value)))
}

operation <- double
cat(ut_integer_text(apply_twice(operation, 7L)), "\n", sep = "")
cat(ut_integer_text(apply_twice(function(value) {
    base::force(value)
    return(value + 3L)
}, 7L)), "\n", sep = "")
