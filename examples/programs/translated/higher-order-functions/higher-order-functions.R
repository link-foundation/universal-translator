double <- function(value) {
    base::force(value)
    return(value * 2L)
}

apply_twice <- function(callback, value) {
    base::force(callback)
    base::force(value)
    return(callback(callback(value)))
}

operation <- double
cat(apply_twice(operation, 7L), "\n", sep = "")
cat(apply_twice(function(value) {
    base::force(value)
    return(value + 3L)
}, 7L), "\n", sep = "")
