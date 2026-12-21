// Print each line of a UTF-8 file.

fun main() {
    val lines = utReadFileLines("input.txt")
    for (line in lines) {
        println(line)
    }
}
