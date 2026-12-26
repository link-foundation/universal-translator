let colors = utMapCreate()
utMapSet(colors, "red", 3)
utMapSet(colors, "blue", 2)
utMapSet(colors, "amber", 1)
let keys = utMapKeys(colors)
for key in keys {
    print("\(key) \(utMapGet(colors, key))")
}
