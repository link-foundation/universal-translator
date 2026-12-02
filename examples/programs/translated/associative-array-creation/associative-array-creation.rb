require_relative "common_library"

colors = map_create()
map_set(colors, "blue", 2)
map_set(colors, "red", 1)
map_set(colors, "blue", 3)
puts map_size(colors)
puts map_get(colors, "blue")
