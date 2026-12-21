# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

make_adder <- function(offset) {
    base::force(offset)
    scale <- 2L
    add <- function(value) {
        base::force(value)
        return(value + offset * scale)
    }
    return(add)
}

add_six <- make_adder(3L)
add_ten <- make_adder(5L)
cat(ut_integer_text(add_six(10L)), "\n", sep = "")
cat(ut_integer_text(add_ten(10L)), "\n", sep = "")
cat(ut_integer_text(add_six(20L)), "\n", sep = "")
