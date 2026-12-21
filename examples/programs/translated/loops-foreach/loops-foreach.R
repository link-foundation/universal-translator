# Loops/Foreach in R: print every element of a collection

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

numbers <- c(1L, 1L, 2L, 3L, 5L, 8L, 13L, 21L)
for (number in numbers) {
    cat(ut_integer_text(number), "\n", sep = "")
}
