package main

import "fmt"

func main() {
	for value := 1; value <= 100; value++ {
		switch {
		case value%15 == 0:
			fmt.Println("FizzBuzz")
		case value%5 == 0:
			fmt.Println("Buzz")
		case value%3 == 0:
			fmt.Println("Fizz")
		default:
			fmt.Println(value)
		}
	}
}
