# Copy the entire input file to a new file without changing its bytes.

source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))

contents <- read_file("input.txt")
write_file("output.txt", contents)
