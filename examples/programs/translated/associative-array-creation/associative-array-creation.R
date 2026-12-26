source("common_library.R")

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

colors <- map_create()
map_set(colors, "blue", 2L)
map_set(colors, "red", 1L)
map_set(colors, "blue", 3L)
cat(ut_integer_text(map_size(colors)), "\n", sep = "")
cat(ut_integer_text(map_get(colors, "blue")), "\n", sep = "")
