# Mutual recursion in R: the Hofstadter Female and Male sequences

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

female <- function(index) {
    if (index == 0L) {
        return(1L)
    }
    return(index - male(female(index - 1L)))
}

male <- function(index) {
    if (index == 0L) {
        return(0L)
    }
    return(index - female(male(index - 1L)))
}

for (index in 0L:19L) {
    cat(ut_integer_text(index), ": ", ut_integer_text(female(index)), " ", ut_integer_text(male(index)), "\n", sep = "")
}
