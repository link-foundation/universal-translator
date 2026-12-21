# Print each line of a UTF-8 file.

source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))

lines <- read_file_lines("input.txt")
for (line in lines) {
    print_line(line)
}
