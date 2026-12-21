void report(String sample) {
    println(sample.codePointCount(0, sample.length()))
    println(sample.getBytes("UTF-8").length)
}

report("møøse")
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
report("J̲o̲s̲é̲")
report("")
