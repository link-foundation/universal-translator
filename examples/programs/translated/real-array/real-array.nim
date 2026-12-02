# Real array values retain their fractional part when stored and read.
var measurements = @[1.0, 2.5]
measurements[0] = measurements[0] + 2.75
measurements[1] = measurements[1] - 43.0
echo measurements.len
echo measurements[0]
echo measurements[1]
