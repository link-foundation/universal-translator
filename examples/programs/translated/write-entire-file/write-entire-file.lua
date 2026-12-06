-- Copy the entire input file to a new file without changing its bytes.

local common_library = require("common_library")

local contents = common_library.read_file("input.txt")
common_library.write_file("output.txt", contents)
