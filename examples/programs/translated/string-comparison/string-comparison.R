# Compare texts in Unicode scalar order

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

cat(ut_integer_text(ut_scalar_compare("😀", "")), "\n", sep = "")
cat(ut_integer_text(ut_scalar_compare("cat", "catalog")), "\n", sep = "")
cat(ut_integer_text(ut_scalar_compare("café", "café")), "\n", sep = "")
cat(ut_integer_text(ut_scalar_compare("é", "é")), "\n", sep = "")
