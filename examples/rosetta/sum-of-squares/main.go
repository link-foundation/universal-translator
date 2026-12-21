package main

import "fmt"

func squaredNorm(vector []float64) float64 {
	result := 0.0
	for _, coordinate := range vector {
		result += coordinate * coordinate
	}
	return result
}

func main() {
	fmt.Println(squaredNorm([]float64{}))
	fmt.Println(squaredNorm([]float64{-2.5}))
	fmt.Println(squaredNorm([]float64{-3, 4, -12}))
	fmt.Println(squaredNorm([]float64{1.5, -2.25, 4.0}))
	fmt.Println(squaredNorm([]float64{-0.5, 0, 3, 2.75, -1.0, 0.125}))
}
