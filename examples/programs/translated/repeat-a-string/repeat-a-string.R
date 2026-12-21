# Repeat a text a given number of times
repeat_ <- function(text, count) {
    result <- ""
    for (index in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(0L, count)) {
        result <- paste0(result, text)
    }
    return(result)
}

cat(repeat_("ha", 5L), "\n", sep = "")
cat(repeat_("*", 3L), "\n", sep = "")
