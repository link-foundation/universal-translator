# Count the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_length
ut_scalar_length <- function(text) {
    length(utf8ToInt(enc2utf8(text)))
}

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

input <- "a😀é"
cat(ut_integer_text(ut_scalar_length(input)), "\n", sep = "")
cat(ut_integer_text(ut_scalar_length("")), "\n", sep = "")
