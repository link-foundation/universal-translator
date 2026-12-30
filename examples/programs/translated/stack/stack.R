source("common_library.R")

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

stack <- stack_create()
stack_push(stack, 1L)
stack_push(stack, 2L)
cat(ut_integer_text(stack_peek(stack)), "\n", sep = "")
cat(ut_integer_text(stack_pop(stack)), "\n", sep = "")
cat(ut_integer_text(stack_pop(stack)), "\n", sep = "")
cat(ut_integer_text(stack_size(stack)), "\n", sep = "")
