package main

import "fmt"

func applyToEach(callback func(int) int) {
	values := []int{1, 2, 3}
	for _, value := range values {
		fmt.Println(callback(value))
	}
}

func main() {
	applyToEach(func(value int) int {
		return value * 3
	})
}
