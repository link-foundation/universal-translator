# Convert temperatures between Celsius and Fahrenheit
to_fahrenheit <- function(celsius) {
    return(celsius * 9.0 / 5.0 + 32.0)
}

to_celsius <- function(fahrenheit) {
    return((fahrenheit - 32.0) * 5.0 / 9.0)
}

cat(to_fahrenheit(37.5), "\n", sep = "")
cat(to_fahrenheit(-17.5), "\n", sep = "")
cat(to_celsius(99.5), "\n", sep = "")
cat(to_celsius(0.5), "\n", sep = "")
