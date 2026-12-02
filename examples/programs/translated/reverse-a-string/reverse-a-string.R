# Reverse the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_characters
ut_scalar_characters <- function(text) {
    intToUtf8(utf8ToInt(enc2utf8(text)), multiple = TRUE)
}

input <- "a😀é"
reversed <- ""
for (scalar in ut_scalar_characters(input)) {
    reversed <- paste0(scalar, reversed)
}
cat(reversed, "\n", sep = "")
