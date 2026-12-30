fun main() {
    val colors = utMapCreate()
    utMapSet(colors, "red", 3)
    utMapSet(colors, "blue", 2)
    utMapSet(colors, "amber", 1)
    val keys = utMapKeys(colors)
    for (key in keys) {
        println("${key} ${utMapGet(colors, key)}")
    }
}
