object Main {
    def main(args: Array[String]): Unit = {
        // Real array values retain their fractional part when stored and read.
        val measurements: Array[Double] = Array(1.0, 2.5)
        measurements(0) = measurements(0) + 2.75
        measurements(1) = measurements(1) - 43
        println(measurements.length)
        println(measurements(0))
        println(measurements(1))
    }
}
