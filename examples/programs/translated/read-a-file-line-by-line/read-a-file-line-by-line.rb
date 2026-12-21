# Print each line of a UTF-8 file.

require_relative "common_library"

lines = read_file_lines("input.txt")
for line in lines
    print(line, "\n")
end
