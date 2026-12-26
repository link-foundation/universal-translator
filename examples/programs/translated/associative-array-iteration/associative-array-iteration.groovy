def colors = CommonLibrary.mapCreate();
CommonLibrary.mapSet(colors, "red", 3)
CommonLibrary.mapSet(colors, "blue", 2)
CommonLibrary.mapSet(colors, "amber", 1)
List<String> keys = CommonLibrary.mapKeys(colors)
for (key in keys) {
    println("${key} ${CommonLibrary.mapGet(colors, key)}")
}
