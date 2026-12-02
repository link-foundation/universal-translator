import std.stdio;

void main() {
    // Real array values retain their fractional part when stored and read.
    double[] measurements = [1.0, 2.5];
    measurements[0] = measurements[0] + 2.75;
    measurements[1] = measurements[1] - 43;
    writeln(cast(long) measurements.length);
    writeln(measurements[0]);
    writeln(measurements[1]);
}
