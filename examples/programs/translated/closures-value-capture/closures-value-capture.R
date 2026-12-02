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
cat(add_six(10L), "\n", sep = "")
cat(add_ten(10L), "\n", sep = "")
cat(add_six(20L), "\n", sep = "")
