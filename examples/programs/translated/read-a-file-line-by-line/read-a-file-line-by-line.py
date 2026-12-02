# Print each line of a UTF-8 file.

from common_library import read_file_lines

lines = read_file_lines("input.txt")
for line in lines:
    print(line)
