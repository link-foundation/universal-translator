object Main {
    def report(sample: String): Unit = {
        println(sample.codePointCount(0, sample.length))
        println(sample.getBytes("UTF-8").length)
    }

    def main(args: Array[String]): Unit = {
        report("møøse")
        report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
        report("J̲o̲s̲é̲")
        report("")
    }
}
