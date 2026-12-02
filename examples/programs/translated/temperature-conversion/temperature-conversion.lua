-- Convert temperatures between Celsius and Fahrenheit
local function to_fahrenheit(celsius)
    return celsius * 9.0 / 5.0 + 32.0
end

local function to_celsius(fahrenheit)
    return (fahrenheit - 32.0) * 5.0 / 9.0
end

print(to_fahrenheit(37.5))
print(to_fahrenheit(-17.5))
print(to_celsius(99.5))
print(to_celsius(0.5))
