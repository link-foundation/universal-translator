# Repeat a text a given number of times
repeat_ <- function(text, count) {
    result <- ""
    index <- 0L
    while (index < count) {
        result <- paste0(result, text)
        index <- index + 1L
    }
    return(result)
}

cat(repeat_("ha", 5L), "\n", sep = "")
cat(repeat_("*", 3L), "\n", sep = "")
