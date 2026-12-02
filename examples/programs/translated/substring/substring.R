# Extract a range by scalar position

# Universal Translator Unicode scalar operation: ut_scalar_slice
ut_scalar_slice <- function(text, start, end) {
    values <- utf8ToInt(enc2utf8(text))
    first <- max(0L, start)
    last <- min(length(values), end)
    if (last <= first) return("")
    intToUtf8(values[seq.int(first + 1L, last)])
}

input <- "a😀éz"
cat(ut_scalar_slice(input, 1L, 4L), "\n", sep = "")
cat(ut_scalar_slice(input, -2L, 2L), "\n", sep = "")
cat(ut_scalar_slice(input, 4L, 2L), "\n", sep = "")
