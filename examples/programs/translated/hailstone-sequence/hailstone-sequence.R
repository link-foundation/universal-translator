# Hailstone sequence in R: count the steps to reach 1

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

hailstone_steps <- function(number) {
    steps <- 0
    while (number != 1) {
        if (ut_integer_remainder(number, 2) == 0) {
            number <- ut_integer_divide(number, 2)
        } else {
            number <- 3 * number + 1
        }
        steps <- steps + 1
    }
    return(steps)
}

for (number in base::as.double(1:10)) {
    cat(ut_integer_text(number), " takes ", ut_integer_text(hailstone_steps(number)), " steps\n", sep = "")
}
