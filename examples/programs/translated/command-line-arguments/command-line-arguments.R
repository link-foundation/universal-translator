# Print each command-line argument in order.

source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))

arguments_list <- process_arguments(FALSE)
for (argument in arguments_list) {
    cat(argument, "\n", sep = "")
}
