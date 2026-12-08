# Universal Translator bounded random operation: ut_random_below2
ut_random_below2 <- function(limit) {
    sample.int(limit, 1L) - 1L
}

while (TRUE) {
    first <- ut_random_below2(20L)
    cat(first, "\n", sep="")
    if (first == 10L) {
        break
    }
    second <- ut_random_below2(20L)
    cat(second, "\n", sep="")
}
