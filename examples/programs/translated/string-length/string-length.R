# Count the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_length
ut_scalar_length <- function(text) {
    length(utf8ToInt(enc2utf8(text)))
}

input <- "a😀é"
cat(ut_scalar_length(input), "\n", sep = "")
cat(ut_scalar_length(""), "\n", sep = "")
