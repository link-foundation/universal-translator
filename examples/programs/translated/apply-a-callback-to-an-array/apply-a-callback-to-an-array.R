apply_to_each <- function(callback) {
    values <- c(1L, 2L, 3L)
    for (value in values) {
        cat(callback(value), "\n", sep = "")
    }
}

apply_to_each(function(value) {
    return(value * 3L)
})
