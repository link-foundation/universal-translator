# Check if a text reads the same in both directions

# Universal Translator Unicode scalar operation: ut_scalar_length
ut_scalar_length <- function(text) {
    length(utf8ToInt(enc2utf8(text)))
}

# Universal Translator Unicode scalar operation: ut_scalar_at
ut_scalar_at <- function(text, index) {
    values <- utf8ToInt(enc2utf8(text))
    if (index < 0 || index >= length(values)) return("")
    intToUtf8(values[[index + 1L]])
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

palindrome <- function(input) {
    size <- ut_scalar_length(input)
    for (index in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(0L, size)) {
        first <- ut_scalar_at(input, index)
        last <- ut_scalar_at(input, size - index - 1L)
        if (ut_scalar_compare(first, last) != 0L) {
            return("no")
        }
    }
    return("yes")
}

cat(palindrome("😀a😀"), "\n", sep = "")
cat(palindrome("😀ab"), "\n", sep = "")
cat(palindrome(""), "\n", sep = "")
