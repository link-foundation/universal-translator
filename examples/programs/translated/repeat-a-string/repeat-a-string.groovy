// Repeat a text a given number of times
String repeat(String text, long count) {
    String result = ""
    for (index in ({ it[0]..<it.max() })([0, count])) {
        result = "${result}${text}"
    }
    return result
}

println(repeat("ha", 5))
println(repeat("*", 3))
