import common_library

let colors = mapCreate()
mapSet(colors, "blue", 2)
mapSet(colors, "red", 1)
mapSet(colors, "blue", 3)
echo mapSize(colors)
echo mapGet(colors, "blue")
