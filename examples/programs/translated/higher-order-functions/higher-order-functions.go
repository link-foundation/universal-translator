package main

import "fmt"

func double(value int) int {
	return value * 2
}

func applyTwice(callback func(int) int, value int) int {
	return callback(callback(value))
}

func main() {
	operation := double
	fmt.Println(applyTwice(operation, 7))
	fmt.Println(applyTwice(func(value int) int {
		return value + 3
	}, 7))
}
