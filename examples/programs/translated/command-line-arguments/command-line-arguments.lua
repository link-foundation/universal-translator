-- Print each command-line argument in order.

local common_library = require("common_library")

local arguments_list = common_library.process_arguments(false)
for _, argument in ipairs(arguments_list) do
    print(argument)
end
