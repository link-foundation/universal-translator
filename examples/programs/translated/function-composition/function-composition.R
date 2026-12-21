# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

square <- function(value) {
    base::force(value)
    return(value * value)
}

add_one <- function(value) {
    base::force(value)
    return(value + 1L)
}

compose <- function(outer, inner) {
    base::force(outer)
    base::force(inner)
    return(function(value) {
        base::force(value)
        return(outer(inner(value)))
    })
}

square_after_add <- compose(square, add_one)
add_after_square <- compose(add_one, square)
cat(ut_integer_text(square_after_add(4L)), "\n", sep = "")
cat(ut_integer_text(add_after_square(4L)), "\n", sep = "")
cat(ut_integer_text(compose(square_after_add, add_after_square)(2L)), "\n", sep = "")
