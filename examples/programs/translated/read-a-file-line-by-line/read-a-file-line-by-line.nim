# Print each line of a UTF-8 file.

import common_library

let lines = readFileLines("input.txt")
for line in lines:
    echo line
