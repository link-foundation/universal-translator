from common_library import map_create, map_set, map_keys, map_get

colors = map_create()
map_set(colors, "red", 3)
map_set(colors, "blue", 2)
map_set(colors, "amber", 1)
keys = map_keys(colors)
for key in keys:
    print(f"{key} {map_get(colors, key)}")
