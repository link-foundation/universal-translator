source("common_library.R")

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

queue <- queue_create()
queue_enqueue(queue, 1L)
queue_enqueue(queue, 2L)
cat(ut_integer_text(queue_peek(queue)), "\n", sep = "")
cat(ut_integer_text(queue_dequeue(queue)), "\n", sep = "")
cat(ut_integer_text(queue_dequeue(queue)), "\n", sep = "")
cat(ut_integer_text(queue_size(queue)), "\n", sep = "")
