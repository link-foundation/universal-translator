package main

import "fmt"

// Convert temperatures between Celsius and Fahrenheit
func toFahrenheit(celsius float64) float64 {
	return float64(celsius * 9.0) / 5.0 + 32.0
}

func toCelsius(fahrenheit float64) float64 {
	return float64((fahrenheit - 32.0) * 5.0) / 9.0
}

func main() {
	fmt.Println(toFahrenheit(37.5))
	fmt.Println(toFahrenheit(-17.5))
	fmt.Println(toCelsius(99.5))
	fmt.Println(toCelsius(0.5))
}
