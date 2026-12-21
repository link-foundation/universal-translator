# Read and print one line supplied on standard input.

source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))

line <- read_line()
print_line(line)
