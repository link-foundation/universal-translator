# Greatest element of a list in R

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

numbers <- c(17L, 4L, 93L, 28L, 65L, 3L, 80L)
greatest <- numbers[1L]
for (number in numbers) {
    if (number > greatest) {
        greatest <- number
    }
}
cat("The greatest element is ", ut_integer_text(greatest), "\n", sep = "")
