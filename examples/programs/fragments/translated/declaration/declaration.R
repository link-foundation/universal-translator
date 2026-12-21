# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

total <- 0L
for (i in 0L:9L) {
    total <- total + i
}
cat(ut_integer_text(total), "\n", sep = "")
