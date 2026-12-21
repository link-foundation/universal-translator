# Sum digits of an integer in R

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

ut_integer_divide <- function(first, second) {
    quotient <- first %/% second
    residue <- first - quotient * second
    if (residue != 0) {
        if (quotient < 0) {
            quotient <- quotient + 1
        }
    }
    if (quotient == 0) {
        quotient <- 0
    }
    return(quotient)
}

ut_integer_remainder <- function(first, second) {
    quotient <- ut_integer_divide(first, second)
    return(first - quotient * second)
}

sum_of_digits <- function(number) {
    total <- 0
    while (number > 0) {
        total <- total + ut_integer_remainder(number, 10)
        number <- ut_integer_divide(number, 10)
    }
    return(total)
}

cat("The digits of 1234567890 sum to ", ut_integer_text(sum_of_digits(1234567890)), "\n", sep = "")
