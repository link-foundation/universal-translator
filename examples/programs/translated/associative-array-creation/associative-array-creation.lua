local common_library = require("common_library")

local colors = common_library.map_create()
common_library.map_set(colors, "blue", 2)
common_library.map_set(colors, "red", 1)
common_library.map_set(colors, "blue", 3)
print(common_library.map_size(colors))
print(common_library.map_get(colors, "blue"))
