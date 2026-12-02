# Copy the entire input file to a new file without changing its bytes.

require_relative "common_library"

contents = read_file("input.txt")
write_file("output.txt", contents)
