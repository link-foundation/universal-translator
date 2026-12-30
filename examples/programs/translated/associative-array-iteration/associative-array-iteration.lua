local common_library = require("common_library")

local colors = common_library.map_create()
common_library.map_set(colors, "red", 3)
common_library.map_set(colors, "blue", 2)
common_library.map_set(colors, "amber", 1)
local keys = common_library.map_keys(colors)
for _, key in ipairs(keys) do
    print(key .. " " .. common_library.map_get(colors, key))
end
