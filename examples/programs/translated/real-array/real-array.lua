-- Real array values retain their fractional part when stored and read.
local measurements = {1.0, 2.5}
measurements[1] = measurements[1] + 2.75
measurements[2] = measurements[2] - 43
print(#measurements)
print(measurements[1])
print(measurements[2])
