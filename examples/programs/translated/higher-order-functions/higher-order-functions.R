double <- function(value) {
    return(value * 2L)
}

apply_twice <- function(callback, value) {
    return(callback(callback(value)))
}

operation <- double
cat(apply_twice(operation, 7L), "\n", sep = "")
cat(apply_twice(function(value) {
    return(value + 3L)
}, 7L), "\n", sep = "")
