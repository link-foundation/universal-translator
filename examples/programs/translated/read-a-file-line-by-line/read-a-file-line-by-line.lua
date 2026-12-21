-- Print each line of a UTF-8 file.

local common_library = require("common_library")

local lines = common_library.read_file_lines("input.txt")
for _, line in ipairs(lines) do
    print(line)
end
