package main

import "fmt"

func square(value int) int {
	return value * value
}

func addOne(value int) int {
	return value + 1
}

func compose(outer func(int) int, inner func(int) int) func(int) int {
	return func(value int) int {
		return outer(inner(value))
	}
}

func main() {
	squareAfterAdd := compose(square, addOne)
	addAfterSquare := compose(addOne, square)
	fmt.Println(squareAfterAdd(4))
	fmt.Println(addAfterSquare(4))
	fmt.Println(compose(squareAfterAdd, addAfterSquare)(2))
}
