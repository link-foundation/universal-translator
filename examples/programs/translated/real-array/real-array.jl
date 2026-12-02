function main()
    # Real array values retain their fractional part when stored and read.
    measurements = [1.0, 2.5]
    measurements[1] = measurements[1] + 2.75
    measurements[2] = measurements[2] - 43
    println(length(measurements))
    println(measurements[1])
    println(measurements[2])
end

main()
