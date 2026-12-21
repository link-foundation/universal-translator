# Towers of Hanoi in R, solved recursively

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

move_disks <- function(count, source, target, spare) {
    if (count == 0L) {
        return(invisible())
    }
    move_disks(count - 1L, source, spare, target)
    cat("Move disk ", ut_integer_text(count), " from ", ut_integer_text(source), " to ", ut_integer_text(target), "\n", sep = "")
    move_disks(count - 1L, spare, target, source)
}

move_disks(4L, 1L, 3L, 2L)
