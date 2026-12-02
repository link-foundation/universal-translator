apply_to_each <- function(callback) {
    base::force(callback)
    values <- c(1L, 2L, 3L)
    for (value in values) {
        cat(callback(value), "\n", sep = "")
    }
}

apply_to_each(function(value) {
    base::force(value)
    return(value * 3L)
})
