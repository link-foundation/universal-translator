void main() {
    // Real array values retain their fractional part when stored and read.
    final measurements = [1.0, 2.5];
    measurements[0] = measurements[0] + 2.75;
    measurements[1] = measurements[1] - 43;
    print(measurements.length);
    print(measurements[0]);
    print(measurements[1]);
}
