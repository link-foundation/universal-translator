# Convert temperatures between Celsius and Fahrenheit
function to_fahrenheit(celsius)
    return celsius * 9.0 / 5.0 + 32.0
end

function to_celsius(fahrenheit)
    return (fahrenheit - 32.0) * 5.0 / 9.0
end

function main()
    println(to_fahrenheit(37.5))
    println(to_fahrenheit(-17.5))
    println(to_celsius(99.5))
    println(to_celsius(0.5))
end

main()
