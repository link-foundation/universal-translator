from common_library import map_create, map_set, map_size, map_get

colors = map_create()
map_set(colors, "blue", 2)
map_set(colors, "red", 1)
map_set(colors, "blue", 3)
print(map_size(colors))
print(map_get(colors, "blue"))
