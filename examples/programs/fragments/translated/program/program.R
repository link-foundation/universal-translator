# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

square <- function(value) {
    return(value * value)
}

cat(ut_integer_text(square(4L)), "\n", sep = "")
