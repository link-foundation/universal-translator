fun main() {
    // Real array values retain their fractional part when stored and read.
    val measurements = doubleArrayOf(1.0, 2.5)
    measurements[0] = measurements[0] + 2.75
    measurements[1] = -40.5
    println(measurements.size)
    println(measurements[0])
    println(measurements[1])
}
