import common_library

let colors = mapCreate()
mapSet(colors, "red", 3)
mapSet(colors, "blue", 2)
mapSet(colors, "amber", 1)
let keys = mapKeys(colors)
for key in keys:
    echo key, " ", mapGet(colors, key)
