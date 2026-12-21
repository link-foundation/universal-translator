# Count non-overlapping occurrences of a substring

# Universal Translator Unicode scalar operation: ut_scalar_length
ut_scalar_length <- function(text) {
    length(utf8ToInt(enc2utf8(text)))
}

# Universal Translator Unicode scalar operation: ut_scalar_slice
ut_scalar_slice <- function(text, start, end) {
    values <- utf8ToInt(enc2utf8(text))
    first <- max(0L, start)
    last <- min(length(values), end)
    if (last <= first) return("")
    intToUtf8(values[seq.int(first + 1L, last)])
}

# Universal Translator Unicode scalar operation: ut_scalar_compare
ut_scalar_compare <- function(left, right) {
    a <- utf8ToInt(enc2utf8(left))
    b <- utf8ToInt(enc2utf8(right))
    for (index in seq_len(min(length(a), length(b)))) {
        if (a[[index]] < b[[index]]) return(-1L)
        if (a[[index]] > b[[index]]) return(1L)
    }
    sign(length(a) - length(b))
}

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

occurrences <- function(haystack, needle) {
    width <- ut_scalar_length(needle)
    if (width == 0L) {
        return(0L)
    }
    count <- 0L
    index <- 0L
    size <- ut_scalar_length(haystack)
    while (index + width <= size) {
        if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0L) {
            count <- count + 1L
            index <- index + width
        } else {
            index <- index + 1L
        }
    }
    return(count)
}

cat(ut_integer_text(occurrences("😀a😀a😀", "😀a")), "\n", sep = "")
cat(ut_integer_text(occurrences("aaaaa", "aa")), "\n", sep = "")
cat(ut_integer_text(occurrences("😀", "")), "\n", sep = "")
