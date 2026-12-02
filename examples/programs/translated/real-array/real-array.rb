# Real array values retain their fractional part when stored and read.
measurements = [1.0, 2.5]
measurements[0] = measurements[0] + 2.75
measurements[1] = measurements[1] - 43
puts measurements.length
puts measurements[0]
puts measurements[1]
