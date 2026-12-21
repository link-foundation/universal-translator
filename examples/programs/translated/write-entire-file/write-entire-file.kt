// Copy the entire input file to a new file without changing its bytes.

fun main() {
    val contents = utReadFile("input.txt")
    utWriteFile("output.txt", contents)
}
