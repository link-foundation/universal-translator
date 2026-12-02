class Program {
    static void Main() {
        /* Real array values retain their fractional part when stored and read. */
        double[] measurements = {1.0, 2.5};
        measurements[0] = measurements[0] + 2.75;
        measurements[1] = measurements[1] - 43;
        System.Console.WriteLine(measurements.Length);
        System.Console.WriteLine(measurements[0]);
        System.Console.WriteLine(measurements[1]);
    }
}
