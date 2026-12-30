fun main() {
    val colors = utMapCreate()
    utMapSet(colors, "blue", 2)
    utMapSet(colors, "red", 1)
    utMapSet(colors, "blue", 3)
    println(utMapSize(colors))
    println(utMapGet(colors, "blue"))
}
