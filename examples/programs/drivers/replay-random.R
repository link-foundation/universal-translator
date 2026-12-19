# Loaded as the user startup profile, so the script keeps its own arguments.
local({
    bound <- as.integer(Sys.getenv("UT_NATIVE_RANDOM_BOUND"))
    tape <- as.integer(strsplit(Sys.getenv("UT_NATIVE_RANDOM_VALUES"), ",", fixed = TRUE)[[1]])
    progress <- file(Sys.getenv("UT_NATIVE_RANDOM_PROGRESS"), open = "ab")
    position <- 1L

    record <- function(event) {
        writeBin(charToRaw(event), progress)
        flush(progress)
    }

    sample <- function(n, size) {
        if (n != bound || size != 1L) {
            record("B")
            stop("random draw bound differs from fixture")
        }
        if (position > length(tape)) {
            record("E")
            stop("random draw after fixture exhaustion")
        }
        record("+")
        value <- tape[[position]]
        position <<- position + 1L
        value + 1L
    }
    assign("sample.int", sample, envir = globalenv())
})
