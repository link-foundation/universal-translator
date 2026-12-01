# Convert temperatures between Celsius and Fahrenheit
def to_fahrenheit(celsius)
    return celsius * 9.0 / 5.0 + 32.0
end

def to_celsius(fahrenheit)
    return (fahrenheit - 32.0) * 5.0 / 9.0
end

puts to_fahrenheit(37.5)
puts to_fahrenheit(-17.5)
puts to_celsius(99.5)
puts to_celsius(0.5)
