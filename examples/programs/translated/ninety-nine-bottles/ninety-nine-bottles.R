# 99 bottles of beer in R

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

bottles <- 99L
while (bottles > 0L) {
    cat(ut_integer_text(bottles), " bottles of beer on the wall, ", ut_integer_text(bottles), " bottles of beer.\n", sep = "")
    cat("Take one down and pass it around, ", ut_integer_text(bottles - 1L), " bottles of beer on the wall.\n", sep = "")
    bottles <- bottles - 1L
}
