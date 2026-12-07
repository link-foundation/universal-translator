fun report(sample: String) {
    val points = sample.codePointCount(0, sample.length)
    val bytes = sample.toByteArray(Charsets.UTF_8).size
    println(points)
    println(bytes)
}

fun main() {
    report("møøse")
    report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
    report("J̲o̲s̲é̲")
    report("")
}
