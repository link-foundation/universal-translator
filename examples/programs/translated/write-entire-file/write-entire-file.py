# Copy the entire input file to a new file without changing its bytes.

from common_library import read_file, write_file

contents = read_file("input.txt")
write_file("output.txt", contents)
