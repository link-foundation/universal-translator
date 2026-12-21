# Sum of squares in R

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

sum_of_squares <- function(limit) {
    total <- 0L
    number <- 1L
    while (number <= limit) {
        total <- total + number * number
        number <- number + 1L
    }
    return(total)
}

limit <- 10L
cat("Sum of squares from 1 to ", ut_integer_text(limit), ":\n", sep = "")
cat(ut_integer_text(sum_of_squares(limit)), "\n", sep = "")
