# Copy the entire input file to a new file without changing its bytes.

import common_library

let contents = utReadFile("input.txt")
utWriteFile("output.txt", contents)
