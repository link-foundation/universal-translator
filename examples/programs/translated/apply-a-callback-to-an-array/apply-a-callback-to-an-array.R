# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

apply_to_each <- function(callback) {
    base::force(callback)
    values <- c(1L, 2L, 3L)
    for (value in values) {
        cat(ut_integer_text(callback(value)), "\n", sep = "")
    }
}

apply_to_each(function(value) {
    base::force(value)
    return(value * 3L)
})
