# Linear search in R: find the position of a value in a list

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

numbers <- c(31L, 41L, 59L, 26L, 53L, 58L, 97L, 93L)
wanted <- 53L
position <- -1L
current <- 0L
for (number in numbers) {
    if (number == wanted && position < 0L) {
        position <- current
    }
    current <- current + 1L
}
cat("Found ", ut_integer_text(wanted), " at position ", ut_integer_text(position), "\n", sep = "")
