source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

count <- function() {
    return(6L * 7L)
}

double <- function() {
    return(2L * 11L)
}

start_count <- function() {
    return(thread_start(count))
}

collect <- function(worker) {
    base::force(worker)
    return(thread_join(worker))
}

first <- start_count()
second <- thread_start(double)
cat(ut_integer_text(collect(first)), "\n", sep = "")
cat(ut_integer_text(thread_join(second)), "\n", sep = "")
