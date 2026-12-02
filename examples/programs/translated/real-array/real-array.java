class Main {
    public static void main(String[] args) {
        // Real array values retain their fractional part when stored and read.
        double[] measurements = {1.0, 2.5};
        measurements[0] = measurements[0] + 2.75;
        measurements[1] = measurements[1] - 43;
        System.out.println(measurements.length);
        System.out.println(measurements[0]);
        System.out.println(measurements[1]);
    }
}
