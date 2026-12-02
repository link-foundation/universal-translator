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

cat(ut_scalar_compare("😀", ""), "\n", sep = "")
cat(ut_scalar_compare("cat", "catalog"), "\n", sep = "")
cat(ut_scalar_compare("café", "café"), "\n", sep = "")
cat(ut_scalar_compare("é", "é"), "\n", sep = "")
