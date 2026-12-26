source("common_library.R")

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

colors <- map_create()
map_set(colors, "red", 3L)
map_set(colors, "blue", 2L)
map_set(colors, "amber", 1L)
keys <- map_keys(colors)
for (key in keys) {
    cat(key, " ", ut_integer_text(map_get(colors, key)), "\n", sep = "")
}
