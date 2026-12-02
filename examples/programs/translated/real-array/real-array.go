package main

import "fmt"

func main() {
	// Real array values retain their fractional part when stored and read.
	measurements := []float64{1.0, 2.5}
	measurements[0] = measurements[0] + 2.75
	measurements[1] = measurements[1] - 43.0
	fmt.Println(len(measurements))
	fmt.Println(measurements[0])
	fmt.Println(measurements[1])
}
