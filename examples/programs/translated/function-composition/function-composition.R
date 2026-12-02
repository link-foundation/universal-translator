square <- function(value) {
    return(value * value)
}

add_one <- function(value) {
    return(value + 1L)
}

compose <- function(outer, inner) {
    return(function(value) {
        return(outer(inner(value)))
    })
}

square_after_add <- compose(square, add_one)
add_after_square <- compose(add_one, square)
cat(square_after_add(4L), "\n", sep = "")
cat(add_after_square(4L), "\n", sep = "")
cat(compose(square_after_add, add_after_square)(2L), "\n", sep = "")
