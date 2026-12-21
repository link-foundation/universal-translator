// Print each line of a UTF-8 file.

List<String> lines = CommonLibrary.readFileLines("input.txt")
for (line in lines) {
    println(line)
}
