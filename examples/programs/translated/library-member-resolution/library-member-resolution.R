# Universal Translator UTF-16 operation: ut_utf16_length
ut_utf16_length <- function(text) {
    values <- utf8ToInt(enc2utf8(text))
    length(values) + sum(values > 65535L)
}

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

# Find an absolute value and count the elements of an array and a string.
signed_value <- -4L
items <- c(1L, 2L, 3L)
text <- "a😀"
cat(ut_integer_text(abs(signed_value)), "\n", sep = "")
cat(ut_integer_text(length(items)), "\n", sep = "")
cat(ut_integer_text(ut_utf16_length(text)), "\n", sep = "")
